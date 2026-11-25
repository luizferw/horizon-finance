/**
 * Test fixture: writes a card purchase the way the removed "register a card
 * purchase by hand" flow did — one full-value transaction plus its installment
 * plan on the card's nominal cycles.
 *
 * Since PRD R10 only the Open Finance sync creates transactions, so the app no
 * longer has this flow. Rows like these still exist from before the rule, and
 * the statement and forecast code must keep reading them correctly, which is
 * what the tests using this fixture check. Never import it from app code.
 */
import { and, eq } from "drizzle-orm";
import {
  creditCardBillingCycles,
  creditCardPurchases,
  creditCards,
  db,
  installmentPlans,
  installments,
  transactions,
} from "@kosh/db";
import { addDays, majorToMinor } from "@kosh/domain";
import {
  addStatementMonths,
  expandInstallmentTail,
  nominalCycleDueDates,
  nominalCycleFor,
} from "@hermes-finance/forecast";
import { recomputeAccountBalances } from "@/modules/accounts/queries";
import { registerCardPurchaseSchema, type RegisterCardPurchaseInput } from "@/modules/finance/validators";

type Trx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Finds the billing cycle a statement month already has, or opens one from
 * the card's nominal cycle math. Idempotent: a second purchase landing in the
 * same statement month reuses the row instead of duplicating it.
 */
async function findOrCreateBillingCycle(
  trx: Trx,
  card: { id: string; defaultClosingDay: number; defaultDueDay: number },
  statementMonth: string,
  dueAt: string,
): Promise<string> {
  const statementDate = `${statementMonth}-01`;
  const previousMonth = addStatementMonths(statementMonth, -1);
  const previousClosesAt = nominalCycleFor(
    `${previousMonth}-01`,
    card.defaultClosingDay,
    card.defaultDueDay,
  ).closesAt;
  const openedAt = addDays(previousClosesAt, 1);

  const [inserted] = await trx
    .insert(creditCardBillingCycles)
    .values({
      creditCardId: card.id,
      statementMonth: statementDate,
      openedAt,
      dueAt,
      status: "open",
    })
    .onConflictDoNothing({
      target: [creditCardBillingCycles.creditCardId, creditCardBillingCycles.statementMonth],
    })
    .returning({ id: creditCardBillingCycles.id });
  if (inserted) return inserted.id;

  const existing = await trx.query.creditCardBillingCycles.findFirst({
    where: and(
      eq(creditCardBillingCycles.creditCardId, card.id),
      eq(creditCardBillingCycles.statementMonth, statementDate),
    ),
    columns: { id: true },
  });
  return existing!.id;
}

/**
 * Records a card purchase, its installment plan, and every installment,
 * atomically. The purchase amount and the installment plan are the economic
 * facts; each installment is assigned to the billing cycle the card's own
 * closing/due days say it lands in (`nominalCycleFor`/`nominalCycleDueDates`
 * from `@hermes-finance/forecast` — the cycle math is never reimplemented
 * here). The last installment absorbs the rounding remainder
 * (`expandInstallmentTail`), so the parcels always sum to the purchase total
 * exactly.
 */
export async function insertManualCardPurchase(userId: string, input: RegisterCardPurchaseInput) {
  const data = registerCardPurchaseSchema.parse(input);
  const card = await db.query.creditCards.findFirst({
    where: and(eq(creditCards.id, data.creditCardId), eq(creditCards.userId, userId)),
  });
  if (!card) throw new Error("Credit card not found.");

  const totalAmountMinor = majorToMinor(data.totalAmount, card.currencyCode);
  const firstCycle = nominalCycleFor(data.purchaseDate, card.defaultClosingDay, card.defaultDueDay);
  const dueDates = nominalCycleDueDates(
    data.purchaseDate,
    card.defaultClosingDay,
    card.defaultDueDay,
    data.totalInstallments,
  );
  // expandInstallmentTail projects the tail *after* `currentInstallmentNumber`,
  // so the anchor month is one before the first cycle this purchase lands in.
  const anchorStatementMonth = addStatementMonths(firstCycle.statementMonth, -1);
  const installmentAmountMinor = Math.round(totalAmountMinor / data.totalInstallments);
  const tail = expandInstallmentTail({
    totalInstallments: data.totalInstallments,
    currentInstallmentNumber: 0,
    installmentAmountMinor,
    currentStatementMonth: anchorStatementMonth,
    totalAmountMinor,
  });

  const result = await db.transaction(async (trx) => {
    const [purchaseTransaction] = await trx
      .insert(transactions)
      .values({
        userId,
        accountId: card.accountId,
        type: "expense",
        status: "posted",
        date: data.purchaseDate,
        amountMinor: -totalAmountMinor,
        currencyCode: card.currencyCode,
        description: data.description,
        merchant: data.merchant ?? null,
        categoryId: data.categoryId ?? null,
      })
      .returning();

    const [purchase] = await trx
      .insert(creditCardPurchases)
      .values({
        creditCardId: card.id,
        transactionId: purchaseTransaction!.id,
        purchaseDate: data.purchaseDate,
        categoryId: data.categoryId ?? null,
        merchant: data.merchant ?? null,
        totalAmountMinor,
      })
      .returning();

    const [plan] = await trx
      .insert(installmentPlans)
      .values({
        creditCardPurchaseId: purchase!.id,
        totalInstallments: data.totalInstallments,
        firstInstallmentNumber: 1,
      })
      .returning();

    const cycleIdByStatementMonth = new Map<string, string>();
    const createdInstallments: Array<typeof installments.$inferSelect> = [];
    for (let index = 0; index < tail.length; index += 1) {
      const entry = tail[index]!;
      const dueAt = dueDates[index]!;
      let cycleId = cycleIdByStatementMonth.get(entry.statementMonth);
      if (!cycleId) {
        cycleId = await findOrCreateBillingCycle(trx, card, entry.statementMonth, dueAt);
        cycleIdByStatementMonth.set(entry.statementMonth, cycleId);
      }
      const [installment] = await trx
        .insert(installments)
        .values({
          installmentPlanId: plan!.id,
          number: entry.number,
          amountMinor: entry.amountMinor,
          billingCycleId: cycleId,
          expectedAt: dueAt,
          status: "projected",
        })
        .returning();
      createdInstallments.push(installment!);
    }

    return {
      transaction: purchaseTransaction!,
      purchase: purchase!,
      plan: plan!,
      installments: createdInstallments,
    };
  });

  await recomputeAccountBalances([card.accountId]);
  return result;
}
