import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { accounts, db, transactions, users } from "@horizon/db";
import { settleLegacyReviewStates } from "./legacy-review-states";

const stamp = randomUUID().slice(0, 8);
const userId = `legacy_review_${stamp}`;
let accountId: string;

type Status = (typeof transactions.$inferInsert)["status"];

async function add(
  status: Status,
  amountMinor: number,
  extra: Partial<typeof transactions.$inferInsert> = {},
): Promise<string> {
  const [row] = await db
    .insert(transactions)
    .values({
      userId,
      accountId,
      type: amountMinor > 0 ? "income" : "expense",
      status,
      date: "2026-03-05",
      amountMinor,
      currencyCode: "BRL",
      description: `row ${status} ${amountMinor}`,
      ...extra,
    })
    .returning({ id: transactions.id });
  return row!.id;
}

async function statusOf(id: string) {
  const row = await db.query.transactions.findFirst({ where: eq(transactions.id, id) });
  return { status: row!.status, suspectedDuplicateOfId: row!.suspectedDuplicateOfId };
}

beforeAll(async () => {
  await db.insert(users).values({ id: userId, name: "Legacy review probe", email: `${userId}@horizon.test` });
  const [account] = await db
    .insert(accounts)
    .values({ userId, name: "Conta", type: "asset", currencyCode: "BRL", openingBalanceMinor: 100_000 })
    .returning({ id: accounts.id });
  accountId = account!.id;
});

afterAll(async () => {
  await db.delete(users).where(eq(users.id, userId));
});

describe("settleLegacyReviewStates (PRD R10)", () => {
  it("posts what waited for review and applies the duplicate policy, once", async () => {
    const imported = await add("imported", -1_000);
    const reviewed = await add("reviewed", -2_000);
    const legacy = await add("posted", -3_000);
    const heldAgainstLegacy = await add("pending", -3_000, {
      externalId: "of-1",
      suspectedDuplicateOfId: legacy,
    });
    const providerOriginal = await add("posted", -4_000, { externalId: "of-2" });
    const heldAgainstProvider = await add("pending", -4_000, {
      externalId: "of-3",
      suspectedDuplicateOfId: providerOriginal,
    });
    const authorization = await add("pending", -5_000, { externalId: "of-4" });
    const handMadePending = await add("pending", -6_000);

    const result = await settleLegacyReviewStates(userId);
    expect(result).toEqual({ posted: 2, releasedDuplicates: 2, rejectedLegacy: 1 });

    expect((await statusOf(imported)).status).toBe("posted");
    expect((await statusOf(reviewed)).status).toBe("posted");
    expect(await statusOf(heldAgainstLegacy)).toEqual({ status: "posted", suspectedDuplicateOfId: null });
    expect(await statusOf(legacy)).toEqual({ status: "rejected", suspectedDuplicateOfId: heldAgainstLegacy });
    // Two provider rows are two real movements: both stay.
    expect((await statusOf(heldAgainstProvider)).status).toBe("posted");
    expect((await statusOf(providerOriginal)).status).toBe("posted");
    // Left for the next sync, and for a person, respectively.
    expect((await statusOf(authorization)).status).toBe("pending");
    expect((await statusOf(handMadePending)).status).toBe("pending");

    const account = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId) });
    expect(account!.currentBalanceMinor).toBe(100_000 - 1_000 - 2_000 - 3_000 - 4_000 - 4_000);

    expect(await settleLegacyReviewStates(userId)).toEqual({
      posted: 0,
      releasedDuplicates: 0,
      rejectedLegacy: 0,
    });
  });
});
