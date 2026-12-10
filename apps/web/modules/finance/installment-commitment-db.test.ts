import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { accounts, bills, creditCards, db, users } from "@horizon/db";
import { addMonthsClamped, todayIso } from "@horizon/domain";
import { insertManualCardPurchase } from "@/test-support/manual-card-purchase";
import { getInstallmentCommitment } from "./installment-commitment";
import { listOpenInstallmentPlans } from "./queries";

/**
 * The committed-instalments panel: the parcels the ledger already holds,
 * month by month, against projected income, and the month the commitment
 * falls most with the plans that end before it.
 */
const stamp = randomUUID();
const userId = `commitment_${stamp}`;
const nextMonth = addMonthsClamped(`${todayIso().slice(0, 7)}-01`, 1);

beforeAll(async () => {
  await db.insert(users).values({ id: userId, name: "Commitment probe", email: `${userId}@horizon.test` });
  const [bank, cardAccount] = await db
    .insert(accounts)
    .values([
      { userId, name: `Bank ${stamp}`, type: "asset", currencyCode: "BRL", openingBalanceMinor: 1_000_000, currentBalanceMinor: 1_000_000 },
      { userId, name: `Card ${stamp}`, type: "credit_card", currencyCode: "BRL" },
    ])
    .returning({ id: accounts.id });
  const [card] = await db
    .insert(creditCards)
    .values({
      userId,
      accountId: cardAccount!.id,
      name: `Gold ${stamp}`,
      currencyCode: "BRL",
      creditLimitMinor: 2_000_000,
      defaultClosingDay: 1,
      defaultDueDay: 10,
      paymentAccountId: bank!.id,
    })
    .returning({ id: creditCards.id });
  const purchase = { creditCardId: card!.id, purchaseDate: todayIso() };
  await insertManualCardPurchase(userId, { ...purchase, totalAmount: 1_200, totalInstallments: 2, description: "Sofa" });
  await insertManualCardPurchase(userId, { ...purchase, totalAmount: 900, totalInstallments: 6, description: "Phone" });
  await db.insert(bills).values({
    userId,
    name: "Salary",
    direction: "receivable",
    expectedAmountMinor: 500_000,
    currencyCode: "BRL",
    recurrence: "monthly",
    nextDueDate: nextMonth,
    dueDay: 1,
    accountId: bank!.id,
  });
});

afterAll(async () => {
  await db.delete(users).where(eq(users.id, userId));
});

describe("installment commitment", () => {
  it("totals the parcels per month, reads them against income and finds when they let go", async () => {
    const plans = await listOpenInstallmentPlans(userId);
    const expected = new Map<string, number>();
    for (const plan of plans) {
      for (const parcel of plan.remainingParcels) {
        const month = parcel.expectedAt.slice(0, 7);
        expected.set(month, (expected.get(month) ?? 0) + parcel.amountMinor);
      }
    }

    const commitment = await getInstallmentCommitment(userId);
    expect(commitment.months).toHaveLength(12);
    expect(commitment.incomeBasis).toBe("projected");
    for (const month of commitment.months) {
      expect(month.totalMinor).toBe(expected.get(month.month) ?? 0);
      if (month.month >= nextMonth.slice(0, 7) && month.month < commitment.months.at(-1)!.month) {
        expect(month.incomeMinor).toBe(500_000);
        expect(month.shareBps).toBe(Math.round((month.totalMinor * 10_000) / 500_000));
      }
    }
    // The sofa's R$ 600 parcels end first and are the biggest fall.
    expect(commitment.drop).toMatchObject({ dropMinor: 60_000, fromMinor: 75_000, toMinor: 15_000 });
    expect(commitment.drop!.endingPlans.map((p) => p.label)).toEqual(["Sofa"]);
  });
});
