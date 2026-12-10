import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { accounts, automationRules, db, transactionTags, transactions, users } from "@horizon/db";
import { listTransactions } from "@/modules/transactions/queries";
import { createRuleCore } from "@/modules/rules/core";
import { executeStoredRule, previewRuleDefinition } from "@/modules/rules/engine";
import type { Scope, ToolContext } from "@/modules/agent/types";
import { tagReadTools, tagWriteTools } from "@/modules/agent/tools/tags";
import { addTagsCore, createTagCore, deleteTagCore, removeTagsCore, updateTagCore } from "./mutations";
import { getTagTotals, listTags } from "./queries";

/**
 * Tags end to end against two isolated users: ownership (a tag or row of
 * another user is a 404, never a write), the Activity filter, the Reports
 * totals (expense and income apart, transfers out, a two-tag row in both), the
 * add_tag rule action, deletion, and the MCP tools on top of the same cores.
 */
const stamp = randomUUID();
const me = `tags_me_${stamp}`;
const other = `tags_other_${stamp}`;
const ctx: ToolContext = { userId: me, currency: "BRL", scopes: ["finance:read", "transactions:write"] as Scope[] };

const tx: Record<"lunch" | "hotel" | "refund" | "move" | "pending" | "untagged", string> = {
  lunch: "",
  hotel: "",
  refund: "",
  move: "",
  pending: "",
  untagged: "",
};
let otherTx: string;

async function seedUser(userId: string) {
  await db.insert(users).values({ id: userId, name: "Tags probe", email: `${userId}@horizon.test` });
  const [bank, savings] = await db
    .insert(accounts)
    .values([
      { userId, name: `Bank ${userId}`, type: "asset", currencyCode: "BRL" },
      { userId, name: `Savings ${userId}`, type: "asset", currencyCode: "BRL" },
    ])
    .returning({ id: accounts.id });
  return { bankId: bank!.id, savingsId: savings!.id };
}

beforeAll(async () => {
  const mine = await seedUser(me);
  const theirs = await seedUser(other);
  const row = (description: string, amountMinor: number, extra: Partial<typeof transactions.$inferInsert> = {}) => ({
    userId: me,
    accountId: mine.bankId,
    type: (amountMinor > 0 ? "income" : "expense") as "income" | "expense",
    status: "posted" as const,
    date: "2026-12-05",
    amountMinor,
    currencyCode: "BRL",
    description,
    ...extra,
  });
  const inserted = await db
    .insert(transactions)
    .values([
      row(`Lunch ${stamp}`, -5_000),
      row(`Hotel ${stamp}`, -40_000, { date: "2026-11-20" }),
      row(`Refund ${stamp}`, 12_000),
      row(`Move ${stamp}`, -100_000, { type: "transfer", transferAccountId: mine.savingsId }),
      row(`Pending ${stamp}`, -7_000, { status: "pending" }),
      row(`Untagged ${stamp}`, -1_000),
    ])
    .returning({ id: transactions.id });
  [tx.lunch, tx.hotel, tx.refund, tx.move, tx.pending, tx.untagged] = inserted.map((r) => r.id) as [
    string, string, string, string, string, string,
  ];
  const [theirRow] = await db
    .insert(transactions)
    .values({ ...row(`Theirs ${stamp}`, -2_000), userId: other, accountId: theirs.bankId })
    .returning({ id: transactions.id });
  otherTx = theirRow!.id;
});

afterAll(async () => {
  await db.delete(users).where(eq(users.id, me));
  await db.delete(users).where(eq(users.id, other));
});

describe("tags", () => {
  let trip: string;
  let reimb: string;

  it("creates tags, refusing a name that differs only in case", async () => {
    trip = (await createTagCore(me, { name: "Trip" })).id;
    reimb = (await createTagCore(me, { name: "Reimbursable" })).id;
    await expect(createTagCore(me, { name: "trip" })).rejects.toMatchObject({ code: "tag_exists" });
    // Another user may use the same name.
    await expect(createTagCore(other, { name: "Trip" })).resolves.toMatchObject({ name: "Trip" });
  });

  it("tags rows idempotently and refuses another user's tag or row", async () => {
    const ids = [tx.lunch, tx.hotel, tx.refund, tx.move, tx.pending];
    expect(await addTagsCore(me, { ids, tagIds: [trip] })).toEqual({ transactions: 5, added: 5 });
    expect(await addTagsCore(me, { ids, tagIds: [trip] })).toEqual({ transactions: 5, added: 0 });
    await addTagsCore(me, { ids: [tx.lunch], tagIds: [reimb] });

    const theirTag = (await listTags(other))[0]!.id;
    await expect(addTagsCore(me, { ids: [tx.lunch], tagIds: [theirTag] })).rejects.toMatchObject({ status: 404 });
    await expect(addTagsCore(me, { ids: [otherTx], tagIds: [trip] })).rejects.toMatchObject({ status: 404 });
    await expect(removeTagsCore(me, { ids: [otherTx], tagIds: [trip] })).rejects.toMatchObject({ status: 404 });
    const theirLinks = await db.select().from(transactionTags).where(eq(transactionTags.userId, other));
    expect(theirLinks).toHaveLength(0);
  });

  it("filters Activity by tag, and another user's tag id matches nothing", async () => {
    const { items, total } = await listTransactions(me, { tagId: reimb, page: 1, pageSize: 50 });
    expect(total).toBe(1);
    expect(items[0]!.id).toBe(tx.lunch);
    expect(items[0]!.tags.map((t) => t.name)).toEqual(["Reimbursable", "Trip"]);

    const theirTag = (await listTags(other))[0]!.id;
    expect((await listTransactions(me, { tagId: theirTag, page: 1, pageSize: 50 })).total).toBe(0);
  });

  it("totals expense and income apart, leaving transfers and pending rows out", async () => {
    const all = await getTagTotals(me);
    const tripTotal = all.totals.find((t) => t.tagId === trip)!;
    // Lunch 50 + Hotel 400 out, Refund 120 in; the transfer and the pending row do not count.
    expect(tripTotal).toMatchObject({ name: "Trip", expenseMinor: 45_000, incomeMinor: 12_000, netMinor: -33_000, count: 3 });
    // The lunch counts under both of its tags.
    expect(all.totals.find((t) => t.tagId === reimb)).toMatchObject({ expenseMinor: 5_000, count: 1 });

    const december = await getTagTotals(me, { from: "2026-12-01", to: "2026-12-31" });
    expect(december.totals.find((t) => t.tagId === trip)).toMatchObject({ expenseMinor: 5_000, incomeMinor: 12_000 });
  });

  it("adds a tag from a rule, counting only rows that did not have it", async () => {
    const work = (await createTagCore(me, { name: "Work" })).id;
    const definition = {
      name: `Tag untagged ${stamp}`,
      matchAll: true,
      runOnImport: false,
      conditions: [{ field: "description_contains" as const, value: `Untagged ${stamp}` }],
      actions: [{ type: "add_tag" as const, value: work }],
    };
    const preview = await previewRuleDefinition(me, { ...definition, actions: [{ type: "add_tag", value: work }] });
    expect(preview).toMatchObject({ matchedCount: 1, alreadyInTargetCount: 0 });

    const rule = await createRuleCore(me, definition);
    expect(await executeStoredRule(me, rule.id, "manual")).toEqual({ matched: 1, applied: 1 });
    expect(await executeStoredRule(me, rule.id, "manual")).toEqual({ matched: 1, applied: 0 });

    // A rule may not add another user's tag.
    const theirTag = (await listTags(other))[0]!.id;
    await expect(
      createRuleCore(me, { ...definition, actions: [{ type: "add_tag", value: theirTag }] }),
    ).rejects.toMatchObject({ status: 404 });

    // Deleting the tag takes it off the row and drops the rule it leaves empty.
    await deleteTagCore(me, work);
    expect(await db.select().from(transactionTags).where(eq(transactionTags.tagId, work))).toHaveLength(0);
    expect(await db.query.automationRules.findFirst({ where: eq(automationRules.id, rule.id) })).toBeUndefined();
  });

  it("renames without losing links, and refuses another user's tag", async () => {
    await updateTagCore(me, trip, { name: "Trip to Floripa" });
    expect((await listTags(me)).find((t) => t.id === trip)).toMatchObject({ name: "Trip to Floripa", transactionCount: 5 });
    const theirTag = (await listTags(other))[0]!.id;
    await expect(updateTagCore(me, theirTag, { name: "Hijacked" })).rejects.toMatchObject({ status: 404 });
    await expect(deleteTagCore(me, theirTag)).rejects.toMatchObject({ status: 404 });
  });

  it("drives the MCP tools through the same cores", async () => {
    const write = async (name: string, args: Record<string, unknown>) => {
      const tool = tagWriteTools.find((t) => t.name === name)!;
      const prepared = await tool.prepare(ctx, tool.input.parse(args));
      return tool.execute(ctx, prepared.payload, randomUUID());
    };
    const readTool = async (name: string, args: Record<string, unknown>) => {
      const tool = tagReadTools.find((t) => t.name === name)!;
      return (await tool.execute(ctx, tool.input.parse(args))).forModel as Record<string, unknown>;
    };

    await write("create_tag", { name: "Company" });
    await write("tag_transactions", { ids: [tx.hotel], tags: ["company"] });
    const totals = (await readTool("get_tag_totals", { tag: "Company" })) as { totals: Array<{ name: string; expenseMinor: number }> };
    expect(totals.totals).toEqual([expect.objectContaining({ name: "Company", expenseMinor: 40_000 })]);

    await write("tag_transactions", { ids: [tx.hotel], tags: ["Company"], mode: "remove" });
    const links = await db
      .select()
      .from(transactionTags)
      .where(and(eq(transactionTags.transactionId, tx.hotel), eq(transactionTags.userId, me)));
    expect(links.map((l) => l.tagId)).toEqual([trip]);

    await expect(write("tag_transactions", { ids: [tx.hotel], tags: ["Nope"] })).rejects.toThrow(/No tag matching/);
  });
});
