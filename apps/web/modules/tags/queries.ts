import "server-only";
import { and, asc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db, tags, transactionTags, transactions } from "@horizon/db";
import { totalsByTag } from "@horizon/domain";
import { getUserSettings } from "@/modules/settings/queries";
import { LEDGER_STATUSES } from "@/modules/transactions/queries";
import { tagTotalsSchema, type TagTotalsInput } from "./validators";

export interface TagWithUsage {
  id: string;
  name: string;
  color: string | null;
  /** Live (not deleted) transactions carrying the tag, whatever their status. */
  transactionCount: number;
}

/** The user's tags, by name, with how many transactions carry each. */
export async function listTags(userId: string): Promise<TagWithUsage[]> {
  const rows = await db
    .select({
      id: tags.id,
      name: tags.name,
      color: tags.color,
      transactionCount: sql<number>`count(${transactions.id})::int`,
    })
    .from(tags)
    .leftJoin(transactionTags, eq(transactionTags.tagId, tags.id))
    .leftJoin(
      transactions,
      and(eq(transactions.id, transactionTags.transactionId), isNull(transactions.deletedAt)),
    )
    .where(eq(tags.userId, userId))
    .groupBy(tags.id)
    .orderBy(asc(sql`lower(${tags.name})`));
  return rows;
}

/** The tags on each of the given transactions, by transaction id. */
export async function tagsByTransaction(
  userId: string,
  transactionIds: string[],
): Promise<Map<string, Array<{ id: string; name: string; color: string | null }>>> {
  const out = new Map<string, Array<{ id: string; name: string; color: string | null }>>();
  if (transactionIds.length === 0) return out;
  const rows = await db
    .select({ transactionId: transactionTags.transactionId, id: tags.id, name: tags.name, color: tags.color })
    .from(transactionTags)
    .innerJoin(tags, eq(tags.id, transactionTags.tagId))
    .where(and(eq(transactionTags.userId, userId), inArray(transactionTags.transactionId, transactionIds)))
    .orderBy(asc(sql`lower(${tags.name})`));
  for (const { transactionId, ...tag } of rows) {
    out.set(transactionId, [...(out.get(transactionId) ?? []), tag]);
  }
  return out;
}

export interface TagTotalNamed {
  tagId: string;
  name: string;
  color: string | null;
  incomeMinor: number;
  expenseMinor: number;
  netMinor: number;
  count: number;
}

export interface TagTotalsReport {
  currencyCode: string;
  from: string | null;
  to: string | null;
  totals: TagTotalNamed[];
}

/**
 * Income and expense per tag between `from` and `to` (each optional), in the
 * default currency — the Reports "By tag" panel and the get_tag_totals tool.
 * Rows counted: live, in the ledger (imported, reviewed, posted), in the
 * default currency; the arithmetic is `totalsByTag` (income rows in, expense
 * rows out, transfers and adjustments left out, a row with two tags in both).
 * Tags with nothing in the window are not listed.
 */
export async function getTagTotals(userId: string, input: TagTotalsInput = {}): Promise<TagTotalsReport> {
  const { from, to } = tagTotalsSchema.parse(input);
  const { currencyCode } = await getUserSettings(userId);
  const rows = await db
    .select({
      id: transactions.id,
      date: transactions.date,
      amountMinor: transactions.amountMinor,
      type: transactions.type,
      status: transactions.status,
      categoryId: transactions.categoryId,
      tagId: transactionTags.tagId,
    })
    .from(transactionTags)
    .innerJoin(transactions, eq(transactions.id, transactionTags.transactionId))
    .where(
      and(
        eq(transactionTags.userId, userId),
        eq(transactions.userId, userId),
        isNull(transactions.deletedAt),
        eq(transactions.currencyCode, currencyCode),
        inArray(transactions.status, [...LEDGER_STATUSES]),
        from ? gte(transactions.date, from) : undefined,
        to ? lte(transactions.date, to) : undefined,
      ),
    );

  // One entry per transaction with all its tags, so the engine sees each row once.
  const byTx = new Map<string, (typeof rows)[number] & { tagIds: string[] }>();
  for (const row of rows) {
    const entry = byTx.get(row.id) ?? { ...row, tagIds: [] };
    entry.tagIds.push(row.tagId);
    byTx.set(row.id, entry);
  }

  const names = new Map((await listTags(userId)).map((tag) => [tag.id, tag]));
  return {
    currencyCode,
    from: from ?? null,
    to: to ?? null,
    totals: totalsByTag([...byTx.values()]).map((total) => ({
      ...total,
      name: names.get(total.tagId)?.name ?? "Unknown",
      color: names.get(total.tagId)?.color ?? null,
    })),
  };
}
