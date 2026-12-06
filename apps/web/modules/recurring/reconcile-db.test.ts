import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  accounts,
  balanceSnapshots,
  db,
  recurringOccurrenceSettlements,
  recurringTransactions,
  transactions,
  users,
} from "@horizon/db";
import { addDays, todayIso } from "@horizon/domain";
import { addMonthsClampedIso } from "@horizon/forecast";
import { recomputeAccountBalances } from "@/modules/accounts/queries";
import { buildUserForecastDetailed, getStatementCheck } from "@/modules/finance/queries";
import { reconcileRecurringCore } from "./reconcile";

/**
 * A salary that lands before its date must not be counted twice (PRD R2, R3).
 *
 * The bank credit arrives two days early, so the opening balance already holds
 * it. Before reconciliation the forecast still projected the rule on its date,
 * and the job then drafted it a second time into the inbox.
 */
const stamp = randomUUID();
const userId = `recurring_reconcile_${stamp}`;
const SALARY_MINOR = 750_000;
const RENT_MINOR = -180_000;
const OPENING_MINOR = 100_000;

const today = todayIso();
const salaryDate = addDays(today, 2);
const rentDate = addDays(today, -1);
let bankId: string;
let salaryRuleId: string;
let rentRuleId: string;
let salaryCreditId: string;
let rentDebitId: string;
let rentDraftId: string;

beforeAll(async () => {
  await db.insert(users).values({ id: userId, name: "Recurring reconcile probe", email: `${userId}@horizon.test` });
  const [bank] = await db
    .insert(accounts)
    .values({
      userId,
      name: `Bank ${stamp}`,
      type: "asset",
      currencyCode: "BRL",
      openingBalanceMinor: OPENING_MINOR,
      currentBalanceMinor: OPENING_MINOR,
    })
    .returning({ id: accounts.id });
  bankId = bank!.id;

  const [salary, rent] = await db
    .insert(recurringTransactions)
    .values([
      {
        userId,
        name: "Salary",
        type: "income",
        accountId: bankId,
        amountMinor: SALARY_MINOR,
        currencyCode: "BRL",
        description: "Salary",
        interval: "monthly",
        nextRunDate: salaryDate,
      },
      {
        userId,
        name: "Rent",
        type: "expense",
        accountId: bankId,
        amountMinor: RENT_MINOR,
        currencyCode: "BRL",
        description: "Rent",
        interval: "monthly",
        // The job already drafted yesterday's rent and moved on.
        nextRunDate: addMonthsClampedIso(rentDate, 1),
      },
    ])
    .returning({ id: recurringTransactions.id });
  salaryRuleId = salary!.id;
  rentRuleId = rent!.id;
  // Created a month ago, so yesterday's rent is an occurrence of the series.
  await db
    .update(recurringTransactions)
    .set({ createdAt: new Date(Date.now() - 40 * 86_400_000) })
    .where(eq(recurringTransactions.id, rentRuleId));

  const [salaryCredit, rentDebit, rentDraft] = await db
    .insert(transactions)
    .values([
      {
        userId,
        accountId: bankId,
        type: "income",
        status: "imported",
        date: today,
        amountMinor: SALARY_MINOR + 12_300,
        currencyCode: "BRL",
        description: "PAGAMENTO SALARIO",
        externalId: `salary-${stamp}`,
      },
      {
        userId,
        accountId: bankId,
        type: "expense",
        status: "imported",
        date: rentDate,
        amountMinor: RENT_MINOR,
        currencyCode: "BRL",
        description: "PIX ALUGUEL",
        externalId: `rent-${stamp}`,
      },
      {
        userId,
        accountId: bankId,
        type: "expense",
        status: "pending",
        date: rentDate,
        amountMinor: RENT_MINOR,
        currencyCode: "BRL",
        description: "Rent",
        recurringTransactionId: rentRuleId,
      },
    ])
    .returning({ id: transactions.id });
  salaryCreditId = salaryCredit!.id;
  rentDebitId = rentDebit!.id;
  rentDraftId = rentDraft!.id;
  await recomputeAccountBalances([bankId]);
});

afterAll(async () => {
  await db.delete(users).where(eq(users.id, userId));
});

describe("recurring reconciliation against the ledger", () => {
  it("settles the early salary and the rent, and retires the rent's draft", async () => {
    const summary = await reconcileRecurringCore(userId, today);
    expect(summary).toMatchObject({ settled: 2, supersededDrafts: 1, staleSettlements: 0 });

    const settlements = await db
      .select()
      .from(recurringOccurrenceSettlements)
      .where(eq(recurringOccurrenceSettlements.userId, userId));
    expect(settlements.map((row) => [row.recurringTransactionId, row.occurrenceDate, row.transactionId]).sort()).toEqual(
      [
        [salaryRuleId, salaryDate, salaryCreditId],
        [rentRuleId, rentDate, rentDebitId],
      ].sort(),
    );

    const [draft] = await db.select().from(transactions).where(eq(transactions.id, rentDraftId));
    expect(draft).toMatchObject({ status: "rejected", suspectedDuplicateOfId: rentDebitId });
  });

  it("is idempotent", async () => {
    expect(await reconcileRecurringCore(userId, today)).toMatchObject({ settled: 0, supersededDrafts: 0 });
    const settlements = await db
      .select({ id: recurringOccurrenceSettlements.id })
      .from(recurringOccurrenceSettlements)
      .where(eq(recurringOccurrenceSettlements.userId, userId));
    expect(settlements).toHaveLength(2);
  });

  it("does not project the salary already in the balance, and keeps next month's", async () => {
    const { forecast } = await buildUserForecastDetailed(userId, 60, { variableSpending: "none" });
    const salaryKeys = forecast.events
      .filter((event) => event.logicalKey.startsWith(`recurring:rule:${salaryRuleId}:`))
      .map((event) => event.expectedAt);
    expect(salaryKeys).not.toContain(salaryDate);
    expect(salaryKeys).toContain(addMonthsClampedIso(salaryDate, 1));
    expect(forecast.openingBalanceMinor).toBe(OPENING_MINOR + SALARY_MINOR + 12_300 + RENT_MINOR);
  });

  it("flags a second ledger row for the same salary against the bank's balance", async () => {
    await db.insert(balanceSnapshots).values({
      userId,
      accountId: bankId,
      amountMinor: OPENING_MINOR + SALARY_MINOR + 12_300 + RENT_MINOR,
      observedAt: today,
      source: "pluggy",
    });
    // Someone approves a hand-made copy of the salary as well.
    const [copy] = await db
      .insert(transactions)
      .values({
        userId,
        accountId: bankId,
        type: "income",
        status: "posted",
        date: salaryDate > today ? today : salaryDate,
        amountMinor: SALARY_MINOR,
        currencyCode: "BRL",
        description: "Salary",
      })
      .returning({ id: transactions.id });
    await recomputeAccountBalances([bankId]);

    const check = await getStatementCheck(userId);
    const bank = check.accounts.find((account) => account.accountId === bankId)!;
    expect(bank).toMatchObject({ status: "DIVERGES", differenceMinor: -SALARY_MINOR });
    expect(bank.suspectedDuplicates).toEqual([
      expect.objectContaining({ ruleId: salaryRuleId, occurrenceDate: salaryDate, transactionIds: [salaryCreditId, copy!.id] }),
    ]);

    // The persisted settlement holds: the copy does not take the occurrence over.
    const [settlement] = await db
      .select()
      .from(recurringOccurrenceSettlements)
      .where(
        and(
          eq(recurringOccurrenceSettlements.recurringTransactionId, salaryRuleId),
          eq(recurringOccurrenceSettlements.occurrenceDate, salaryDate),
        ),
      );
    expect(settlement!.transactionId).toBe(salaryCreditId);
  });

  it("returns the occurrence to owed when its settling row is deleted", async () => {
    await db.update(transactions).set({ deletedAt: new Date() }).where(eq(transactions.id, rentDebitId));
    const summary = await reconcileRecurringCore(userId, today);
    expect(summary.staleSettlements).toBe(1);
    const remaining = await db
      .select()
      .from(recurringOccurrenceSettlements)
      .where(eq(recurringOccurrenceSettlements.recurringTransactionId, rentRuleId));
    expect(remaining).toEqual([]);
  });
});
