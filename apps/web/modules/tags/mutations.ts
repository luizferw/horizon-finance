"use server";

import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { automationRuleActions, automationRules, db, tags, transactionTags, transactions } from "@horizon/db";
import { requireUser } from "@/lib/session";
import { ApiError } from "@/modules/shared/api";
import { logAudit } from "@/modules/shared/audit";
import { assertTagsOwned } from "@/modules/shared/ownership";
import {
  createTagSchema,
  tagTransactionsSchema,
  updateTagSchema,
  type CreateTagInput,
  type TagTransactionsInput,
  type UpdateTagInput,
} from "./validators";

/**
 * Tags are a free grouping on transactions (see `tags` in the schema). Every
 * function here is session-free and takes `userId`, so the Activity screen and
 * the MCP tools share one implementation; the session-bound wrappers below only
 * add `requireUser` and revalidation.
 */

function revalidateTags() {
  revalidatePath("/transactions");
  revalidatePath("/reports");
  revalidatePath("/automations");
}

/** Same name ignoring case, among the user's tags (optionally excluding one). */
async function assertNameFree(userId: string, name: string, exceptId?: string) {
  const clash = await db.query.tags.findFirst({
    where: and(
      eq(tags.userId, userId),
      sql`lower(${tags.name}) = lower(${name})`,
      exceptId ? ne(tags.id, exceptId) : undefined,
    ),
    columns: { id: true },
  });
  if (clash) throw new ApiError(409, "tag_exists", `There is already a tag called "${name}".`);
}

export async function createTagCore(userId: string, input: CreateTagInput) {
  const data = createTagSchema.parse(input);
  await assertNameFree(userId, data.name);
  const [tag] = await db
    .insert(tags)
    .values({ userId, name: data.name, color: data.color ?? null })
    .returning();
  await logAudit({ userId, action: "tag.created", entityType: "tag", entityId: tag!.id, data: { name: data.name } });
  return tag!;
}

export async function createTag(input: CreateTagInput) {
  const user = await requireUser();
  const tag = await createTagCore(user.id, input);
  revalidateTags();
  return tag;
}

export async function updateTagCore(userId: string, tagId: string, input: UpdateTagInput) {
  const data = updateTagSchema.parse(input);
  await assertTagsOwned(userId, [tagId]);
  if (data.name) await assertNameFree(userId, data.name, tagId);
  const [tag] = await db
    .update(tags)
    .set({
      ...(data.name ? { name: data.name } : {}),
      ...(data.color !== undefined ? { color: data.color ?? null } : {}),
    })
    .where(and(eq(tags.id, tagId), eq(tags.userId, userId)))
    .returning();
  await logAudit({ userId, action: "tag.updated", entityType: "tag", entityId: tagId, data: { changed: Object.keys(data) } });
  return tag!;
}

export async function updateTag(tagId: string, input: UpdateTagInput) {
  const user = await requireUser();
  const tag = await updateTagCore(user.id, tagId, input);
  revalidateTags();
  return tag;
}

/**
 * Delete a tag. It comes off every transaction (by cascade); the rows
 * themselves are untouched. Automation actions that added it go too, and a
 * rule left with no action is deleted, since it would do nothing.
 */
export async function deleteTagCore(userId: string, tagId: string) {
  const existing = await db.query.tags.findFirst({ where: and(eq(tags.id, tagId), eq(tags.userId, userId)) });
  if (!existing) throw new ApiError(404, "not_found", "Tag not found.");

  const rulesTouched = await db.transaction(async (trx) => {
    const actions = await trx
      .select({ id: automationRuleActions.id, ruleId: automationRuleActions.ruleId })
      .from(automationRuleActions)
      .innerJoin(automationRules, eq(automationRules.id, automationRuleActions.ruleId))
      .where(
        and(
          eq(automationRules.userId, userId),
          eq(automationRuleActions.type, "add_tag"),
          eq(automationRuleActions.value, tagId),
        ),
      );
    const ruleIds = [...new Set(actions.map((a) => a.ruleId))];
    if (actions.length > 0) {
      await trx.delete(automationRuleActions).where(inArray(automationRuleActions.id, actions.map((a) => a.id)));
      await trx.delete(automationRules).where(
        and(
          inArray(automationRules.id, ruleIds),
          sql`NOT EXISTS (SELECT 1 FROM ${automationRuleActions} WHERE ${automationRuleActions.ruleId} = ${automationRules.id})`,
        ),
      );
    }
    await trx.delete(tags).where(and(eq(tags.id, tagId), eq(tags.userId, userId)));
    return ruleIds.length;
  });

  await logAudit({ userId, action: "tag.deleted", entityType: "tag", entityId: tagId, data: { name: existing.name, rulesTouched } });
  return { name: existing.name, rulesTouched };
}

export async function deleteTag(tagId: string) {
  const user = await requireUser();
  const result = await deleteTagCore(user.id, tagId);
  revalidateTags();
  return result;
}

/** The ids among `ids` that are the user's live (not deleted) transactions. */
async function ownedTransactionIds(userId: string, ids: string[]) {
  const rows = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(inArray(transactions.id, ids), eq(transactions.userId, userId), isNull(transactions.deletedAt)));
  return rows.map((row) => row.id);
}

/**
 * Put tags on transactions. A row that already has a tag keeps it once.
 * Returns how many (transaction, tag) pairs were new.
 */
export async function addTagsCore(userId: string, input: TagTransactionsInput) {
  const data = tagTransactionsSchema.parse(input);
  await assertTagsOwned(userId, data.tagIds);
  const ids = await ownedTransactionIds(userId, data.ids);
  // 404 for another tenant's id too — a 403 would confirm it exists.
  if (ids.length !== new Set(data.ids).size) throw new ApiError(404, "not_found", "Transaction not found.");

  const inserted = await db
    .insert(transactionTags)
    .values(ids.flatMap((transactionId) => data.tagIds.map((tagId) => ({ transactionId, tagId, userId }))))
    .onConflictDoNothing()
    .returning({ transactionId: transactionTags.transactionId });

  await logAudit({
    userId,
    action: "transaction.tagged",
    entityType: "transaction",
    data: { count: ids.length, tagIds: data.tagIds, added: inserted.length },
  });
  return { transactions: ids.length, added: inserted.length };
}

export async function addTags(input: TagTransactionsInput) {
  const user = await requireUser();
  const result = await addTagsCore(user.id, input);
  revalidateTags();
  return result;
}

/** Take tags off transactions. Returns how many (transaction, tag) pairs were removed. */
export async function removeTagsCore(userId: string, input: TagTransactionsInput) {
  const data = tagTransactionsSchema.parse(input);
  await assertTagsOwned(userId, data.tagIds);
  const ids = await ownedTransactionIds(userId, data.ids);
  if (ids.length !== new Set(data.ids).size) throw new ApiError(404, "not_found", "Transaction not found.");

  const removed = await db
    .delete(transactionTags)
    .where(
      and(
        eq(transactionTags.userId, userId),
        inArray(transactionTags.transactionId, ids),
        inArray(transactionTags.tagId, data.tagIds),
      ),
    )
    .returning({ transactionId: transactionTags.transactionId });

  await logAudit({
    userId,
    action: "transaction.untagged",
    entityType: "transaction",
    data: { count: ids.length, tagIds: data.tagIds, removed: removed.length },
  });
  return { transactions: ids.length, removed: removed.length };
}

export async function removeTags(input: TagTransactionsInput) {
  const user = await requireUser();
  const result = await removeTagsCore(user.id, input);
  revalidateTags();
  return result;
}
