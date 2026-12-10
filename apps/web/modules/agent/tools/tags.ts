import "server-only";
import { z } from "zod";
import { formatMoney } from "@horizon/domain";
import { getTransaction } from "@/modules/transactions/queries";
import { getTagTotals, listTags } from "@/modules/tags/queries";
import {
  addTagsCore,
  createTagCore,
  deleteTagCore,
  removeTagsCore,
  updateTagCore,
} from "@/modules/tags/mutations";
import type { ReadTool, WriteTool } from "../types";
import { isoDateSchema, read, resolveNamedTag, write } from "./shared";

/**
 * Tags: a free grouping on transactions, independent of the category, shown on
 * the Activity screen (chips on each row, a tag filter, tag/untag in bulk) and
 * totalled on Reports' "By tag" panel. Tags never budget or project anything.
 */

type Outcome = Awaited<ReturnType<WriteTool["execute"]>>;

function completed(title: string, detail?: string, data?: unknown): Outcome {
  const outcome = { status: "completed" as const, title, detail, data };
  return outcome;
}

const TOTALS_METHOD =
  "How each total is computed: rows that are live (not deleted), in a ledger status (imported, reviewed, posted — pending and rejected rows do not count), in the default currency, and dated inside from..to (inclusive; either end may be omitted). incomeMinor = sum of income rows' amounts (positive); expenseMinor = sum of expense rows' amounts as a positive magnitude; netMinor = incomeMinor − expenseMinor; count = income and expense rows counted. Transfers between your own accounts, adjustments and opening balances are left out, as in every other report (PRD R5). A row with two tags counts in full under each, so tag totals must not be added together into a grand total. Amounts are integer minor units. Tags with nothing in the window are omitted.";

export const tagReadTools: ReadTool[] = [
  read({
    name: "list_tags",
    title: "List tags",
    description:
      "Every tag, by name (the tag picker on the Activity screen): id, name, color and transactionCount = live (not deleted) transactions carrying it, whatever their status. Tags are a free grouping across categories (a trip, a renovation, 'reimbursable'); they never budget or project anything. For money per tag use get_tag_totals; for the rows use search_transactions with tag.",
    requiredScope: "finance:read",
    input: z.object({}),
    async execute(ctx) {
      return { forModel: { tags: await listTags(ctx.userId) } };
    },
  }),

  read({
    name: "get_tag_totals",
    title: "Totals by tag",
    description: `The "By tag" card on Activity › Patterns: money in and out per tag over a period. ${TOTALS_METHOD} Sorted by expense, largest first. The screen's period chips map to: this month = first..last day of the current month, this year = Jan 1..Dec 31, all time = no from/to.`,
    requiredScope: "finance:read",
    input: z.object({
      from: isoDateSchema.optional().describe("first day, inclusive (yyyy-MM-dd)"),
      to: isoDateSchema.optional().describe("last day, inclusive (yyyy-MM-dd)"),
      tag: z.string().max(60).optional().describe("only this tag (name)"),
    }),
    async execute(ctx, args) {
      const report = await getTagTotals(ctx.userId, { from: args.from, to: args.to });
      const only = args.tag ? await resolveNamedTag(ctx.userId, args.tag) : null;
      return {
        forModel: {
          ...report,
          totals: only ? report.totals.filter((t) => t.tagId === only.id) : report.totals,
        },
      };
    },
  }),
];

const tagIdsByName = async (userId: string, names: string[]) => {
  const resolved = await Promise.all(names.map((name) => resolveNamedTag(userId, name)));
  return [...new Map(resolved.map((tag) => [tag.id, tag])).values()];
};

export const tagWriteTools: WriteTool[] = [
  write({
    name: "create_tag",
    title: "Create tag",
    description:
      "Create a tag (name up to 60 characters, optional color). Names are unique per user ignoring case; an existing name is refused. A new tag is on no transaction yet: use tag_transactions, or a rule with the add_tag action.",
    risk: "write",
    requiredScope: "transactions:write",
    input: z.object({ name: z.string().trim().min(1).max(60), color: z.string().max(40).optional() }),
    async prepare(_ctx, args) {
      return { payload: args, title: "Create tag?", summary: args.name, fields: [{ label: "Name", value: args.name }], undoable: true };
    },
    async execute(ctx, payload) {
      const tag = await createTagCore(ctx.userId, payload as { name: string; color?: string });
      return completed("Tag created", tag.name, { id: tag.id, name: tag.name });
    },
  }),

  write({
    name: "update_tag",
    title: "Edit tag",
    description:
      "Rename a tag or change its color (the tag found by its current name). The transactions carrying it keep it; totals follow the tag, not the name. A name another tag already has (ignoring case) is refused.",
    risk: "write",
    requiredScope: "transactions:write",
    input: z.object({
      tag: z.string().min(1).describe("current tag name"),
      name: z.string().trim().min(1).max(60).optional(),
      color: z.string().max(40).nullable().optional(),
    }),
    async prepare(ctx, args) {
      const tag = await resolveNamedTag(ctx.userId, args.tag);
      if (args.name === undefined && args.color === undefined) throw new Error("Nothing to change: pass name or color.");
      return {
        payload: { id: tag.id, changes: { name: args.name, color: args.color } },
        title: "Edit tag?",
        summary: tag.name,
        fields: [
          { label: "Tag", value: tag.name },
          ...(args.name ? [{ label: "Name", value: `${tag.name} → ${args.name}` }] : []),
          ...(args.color !== undefined ? [{ label: "Color", value: args.color ?? "Automatic" }] : []),
        ],
        undoable: true,
      };
    },
    async execute(ctx, payload) {
      const p = payload as { id: string; changes: { name?: string; color?: string | null } };
      const tag = await updateTagCore(ctx.userId, p.id, p.changes);
      return completed("Tag updated", tag.name, { id: tag.id, name: tag.name, color: tag.color });
    },
  }),

  write({
    name: "delete_tag",
    title: "Delete tag",
    description:
      "Delete a tag (found by name). It comes off every transaction that carried it; the transactions themselves are untouched. Automation actions that added it are removed, and a rule left with no action is deleted. Cannot be undone.",
    risk: "sensitive",
    requiredScope: "transactions:write",
    input: z.object({ tag: z.string().min(1).describe("tag name") }),
    async prepare(ctx, args) {
      const tag = await resolveNamedTag(ctx.userId, args.tag);
      return {
        payload: { id: tag.id },
        title: "Delete this tag?",
        summary: tag.name,
        fields: [
          { label: "Tag", value: tag.name },
          { label: "On transactions", value: String(tag.transactionCount) },
        ],
        warning: "It comes off every transaction and out of every rule.",
        undoable: false,
      };
    },
    async execute(ctx, payload) {
      const p = payload as { id: string };
      const result = await deleteTagCore(ctx.userId, p.id);
      return completed("Tag deleted", result.name, { id: p.id, ...result });
    },
  }),

  write({
    name: "tag_transactions",
    title: "Tag or untag transactions",
    description:
      "Put tags on, or take them off, a list of transaction ids (up to 500) — the Activity screen's tag chips on one transaction, and its Tag/Untag buttons on a selection. mode add (default) keeps any tag a row already has and does not duplicate one it carries; mode remove takes only the named tags off. tags are tag names (they must exist: create_tag first). Every id must be one of your live transactions, else nothing is written. Returns how many transactions were touched and how many tag links were added or removed. Tags change no balance, budget or forecast; they only regroup rows for search_transactions (tag filter) and get_tag_totals.",
    risk: "write",
    requiredScope: "transactions:write",
    input: z.object({
      ids: z.array(z.string().uuid()).min(1).max(500),
      tags: z.array(z.string().min(1)).min(1).max(20).describe("tag names"),
      mode: z.enum(["add", "remove"]).default("add"),
    }),
    async prepare(ctx, args) {
      const tags = await tagIdsByName(ctx.userId, args.tags);
      const sample = (await Promise.all(args.ids.slice(0, 6).map((id) => getTransaction(ctx.userId, id)))).filter(
        (tx): tx is NonNullable<typeof tx> => !!tx,
      );
      return {
        payload: { ids: args.ids, tagIds: tags.map((t) => t.id), mode: args.mode },
        title: args.mode === "add" ? "Tag these?" : "Untag these?",
        summary: `${args.ids.length} transaction(s) ${args.mode === "add" ? "+" : "−"} ${tags.map((t) => t.name).join(", ")}`,
        fields: [
          { label: "Tags", value: tags.map((t) => t.name).join(", ") },
          ...sample.map((tx) => ({
            label: tx.date,
            value: `${tx.description} · ${formatMoney(tx.amountMinor, tx.currencyCode)}`,
          })),
        ],
        affectedCount: args.ids.length,
        undoable: true,
      };
    },
    async execute(ctx, payload) {
      const p = payload as { ids: string[]; tagIds: string[]; mode: "add" | "remove" };
      if (p.mode === "remove") {
        const r = await removeTagsCore(ctx.userId, { ids: p.ids, tagIds: p.tagIds });
        return completed(`Removed ${r.removed} tag link(s)`, undefined, r);
      }
      const r = await addTagsCore(ctx.userId, { ids: p.ids, tagIds: p.tagIds });
      return completed(`Added ${r.added} tag link(s)`, undefined, r);
    },
  }),
];
