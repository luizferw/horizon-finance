import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { accounts, bills, db, users } from "@horizon/db";
import { addMonthsClamped, todayIso } from "@horizon/domain";
import { createGoalCore } from "@/modules/goals/mutations";
import { simulateUserPurchase } from "./simulation";

/**
 * The cost of a decision on a simulated purchase: the share of the month's
 * projected income it takes, and how many months later it makes a goal with a
 * monthly contribution — both from the engine, on the simulation's baseline.
 */
const stamp = randomUUID();
const userId = `decision_${stamp}`;
const nextMonth = addMonthsClamped(`${todayIso().slice(0, 7)}-01`, 1);

beforeAll(async () => {
  await db.insert(users).values({ id: userId, name: "Decision probe", email: `${userId}@horizon.test` });
  const [bank, savings] = await db
    .insert(accounts)
    .values([
      { userId, name: `Bank ${stamp}`, type: "asset", currencyCode: "BRL", openingBalanceMinor: 2_000_000, currentBalanceMinor: 2_000_000 },
      { userId, name: `XP ${stamp}`, type: "asset", currencyCode: "BRL" },
    ])
    .returning({ id: accounts.id });
  // A salary of R$ 5.000 on the 1st of every month, from next month on.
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
  await createGoalCore(userId, {
    name: "Reserva",
    targetAmount: 12_000,
    currentAmount: 0,
    currencyCode: "BRL",
    accountId: savings!.id,
    monthlyContribution: 1_000,
    contributionDay: 1,
  });
});

afterAll(async () => {
  await db.delete(users).where(eq(users.id, userId));
});

describe("decision cost", () => {
  it("reads the purchase against the month's income and the goal it delays", async () => {
    const result = await simulateUserPurchase(userId, {
      id: "tv",
      label: "TV",
      method: "pix",
      amountMinor: 100_000,
      purchaseDate: `${nextMonth.slice(0, 7)}-10`,
    });
    const cost = result.decisionCost;
    expect(cost.incomeBasis).toBe("projected");
    expect(cost.months).toEqual([
      { month: nextMonth.slice(0, 7), outflowMinor: 100_000, incomeMinor: 500_000, shareBps: 2_000 },
    ]);
    expect(cost.peak).toEqual({ month: nextMonth.slice(0, 7), shareBps: 2_000 });
    // R$ 12.000 at R$ 1.000 a month is 12 months; R$ 1.000 more is one more.
    expect(cost.goalDelays).toEqual([
      expect.objectContaining({ label: "Reserva", monthsToGoalBefore: 12, monthsToGoalAfter: 13, monthsDelayed: 1 }),
    ]);
  });
});
