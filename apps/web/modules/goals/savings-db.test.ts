import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { accounts, db, transactions, users } from "@horizon/db";
import { todayIso } from "@horizon/domain";
import { recomputeAccountBalances } from "@/modules/accounts/queries";
import { buildUserForecastDetailed, getFinancePosition } from "@/modules/finance/queries";
import { createGoalCore, updateGoalCore } from "./mutations";

/**
 * "Pay yourself first" end to end: a goal's monthly contribution turns its
 * account into a savings account (out of the spendable position), is held in
 * the forecast as an outflow from its day, and is settled — not counted twice —
 * when the real transfer into the savings account arrives.
 */
const stamp = randomUUID();
const userId = `savings_${stamp}`;
const today = todayIso();
let bankId: string;
let savingsId: string;
let goalId: string;

beforeAll(async () => {
  await db.insert(users).values({ id: userId, name: "Savings probe", email: `${userId}@horizon.test` });
  const [bank, savings] = await db
    .insert(accounts)
    .values([
      { userId, name: `Bank ${stamp}`, type: "asset", currencyCode: "BRL", openingBalanceMinor: 500_000, currentBalanceMinor: 500_000 },
      { userId, name: `XP ${stamp}`, type: "asset", currencyCode: "BRL", openingBalanceMinor: 20_000, currentBalanceMinor: 20_000 },
    ])
    .returning({ id: accounts.id });
  bankId = bank!.id;
  savingsId = savings!.id;
});

afterAll(async () => {
  await db.delete(users).where(eq(users.id, userId));
});

const savingsEvents = async () =>
  (await buildUserForecastDetailed(userId, 40)).forecast.events.filter((e) => e.sourceType === "savings_contribution");

describe("pay yourself first", () => {
  it("refuses a contribution without an account, or with only half of it", async () => {
    await expect(
      createGoalCore(userId, { name: "No account", targetAmount: 1000, monthlyContribution: 100, contributionDay: 5 } as never),
    ).rejects.toMatchObject({ code: "contribution_needs_account" });
    await expect(
      createGoalCore(userId, { name: "Half", targetAmount: 1000, accountId: savingsId, monthlyContribution: 100 } as never),
    ).rejects.toMatchObject({ code: "contribution_incomplete" });
  });

  it("makes the account savings: out of the spendable position, still the goal's", async () => {
    expect((await getFinancePosition(userId)).balanceMinor).toBe(520_000);
    const goal = await createGoalCore(userId, {
      name: "Reserva",
      targetAmount: 12_000,
      currentAmount: 0,
      currencyCode: "BRL",
      accountId: savingsId,
      // Due today, so this cycle is owed right away.
      monthlyContribution: 1_000,
      contributionDay: Number(today.slice(8, 10)),
    });
    goalId = goal.id;
    expect(goal).toMatchObject({ monthlyContributionMinor: 100_000, contributionStartDate: today });
    const account = await db.query.accounts.findFirst({ where: eq(accounts.id, savingsId) });
    expect(account!.isSavings).toBe(true);
    const position = await getFinancePosition(userId);
    expect(position.balanceMinor).toBe(500_000);
    expect(position.accounts.map((a) => a.id)).toEqual([bankId]);
  });

  it("holds the month's amount as an outflow today, and the next one on its day", async () => {
    const events = await savingsEvents();
    expect(events[0]).toMatchObject({ expectedAt: today, amountMinor: -100_000 });
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(events[1]!.amountMinor).toBe(-100_000);
  });

  it("is settled by the real transfer, without counting it twice", async () => {
    await db.insert(transactions).values({
      userId,
      accountId: bankId,
      transferAccountId: savingsId,
      type: "transfer",
      status: "posted",
      date: today,
      amountMinor: -60_000,
      currencyCode: "BRL",
      description: "TED para XP",
    });
    await recomputeAccountBalances([bankId, savingsId]);

    // The transfer already left the spendable position…
    expect((await getFinancePosition(userId)).balanceMinor).toBe(440_000);
    // …so only the rest of the month's amount is still held.
    const events = await savingsEvents();
    expect(events[0]).toMatchObject({ expectedAt: today, amountMinor: -40_000 });
  });

  it("stops when the contribution is removed", async () => {
    await updateGoalCore(userId, goalId, { monthlyContribution: null, contributionDay: null });
    expect(await savingsEvents()).toEqual([]);
  });
});
