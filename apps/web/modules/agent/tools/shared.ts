import "server-only";
import { z, type ZodType } from "zod";
import { addMonthsClamped, formatMoney, majorToMinor, todayIso } from "@horizon/domain";
import { listAccounts } from "@/modules/accounts/queries";
import { listCategories } from "@/modules/taxonomy/queries";
import { listTags } from "@/modules/tags/queries";
import type { PreparedWrite, ReadTool, ReadToolResult, Scope, ToolContext, WriteTool } from "../types";

/* ── definition helpers (infer arg type from the zod schema) ────────────── */

export function read<S extends ZodType>(t: {
  name: string;
  title: string;
  description: string;
  requiredScope: Scope;
  input: S;
  execute: (ctx: ToolContext, args: z.infer<S>) => Promise<ReadToolResult>;
}): ReadTool<z.infer<S>> {
  return { kind: "read", risk: "read", ...t };
}

export function write<S extends ZodType>(t: {
  name: string;
  title: string;
  description: string;
  risk: "write" | "sensitive";
  requiredScope: Scope;
  input: S;
  prepare: (ctx: ToolContext, args: z.infer<S>) => Promise<PreparedWrite>;
  execute: WriteTool<z.infer<S>>["execute"];
}): WriteTool<z.infer<S>> {
  return { kind: "write", ...t };
}

/* ── shared resolution (names → owned ids; never trust model ids blindly) ─ */

export async function resolveAccount(userId: string, hint?: string) {
  const accounts = (await listAccounts(userId)).filter((a) => !a.isArchived);
  if (!hint) return accounts[0] ?? null;
  const h = hint.toLowerCase();
  return (
    accounts.find((a) => a.name.toLowerCase() === h) ??
    accounts.find((a) => a.name.toLowerCase().includes(h)) ??
    accounts[0] ??
    null
  );
}

export async function resolveCategory(userId: string, hint?: string | null) {
  if (!hint) return null;
  const cats = await listCategories(userId);
  const h = hint.toLowerCase();
  return (
    cats.find((c) => c.name.toLowerCase() === h) ??
    cats.find((c) => c.name.toLowerCase().includes(h)) ??
    null
  );
}

export function monthIsoFor(period?: "this_month" | "last_month") {
  return period === "last_month" ? addMonthsClamped(todayIso(), -1) : todayIso();
}

export function monthLabel(iso: string) {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(
    new Date(`${iso.slice(0, 7)}-01T00:00:00`),
  );
}

/**
 * One of the user's tags by name: exact (ignoring case) first, else the only
 * partial match. No fallback — tagging the wrong thing silently is worse than
 * an error, so an unknown or ambiguous name fails.
 */
export async function resolveNamedTag(userId: string, name: string) {
  const tags = await listTags(userId);
  const h = name.trim().toLowerCase();
  const exact = tags.find((t) => t.name.toLowerCase() === h);
  if (exact) return exact;
  const partial = tags.filter((t) => t.name.toLowerCase().includes(h));
  if (partial.length === 1) return partial[0]!;
  if (partial.length > 1) {
    throw new Error(`"${name}" matches several tags (${partial.map((t) => t.name).join(", ")}); use the exact name.`);
  }
  throw new Error(`No tag matching "${name}". Create it with create_tag first.`);
}

/** How `decisionCost` is computed; shared by simulate_purchase and get_purchase_plan_impact. */
export const DECISION_COST_NOTE =
  "decisionCost — the cost of the decision beyond 'does it fit', computed by the engine (decisionCost in @horizon/planning) from the same baseline forecast: " +
  "incomeBasis says where monthly income came from: 'projected' = the forecast's inflows (bills to receive, recurring income) per month, a month counting only when the horizon covers all of it, the current month also adding income already received in the ledger this month; 'history' = nothing is projected, so the average monthly income of the last 6 complete months stands in for every month; 'none' = neither exists. " +
  "months[] = per month the purchase's outflow (monthlyImpactMinor), incomeMinor (null when unknown) and shareBps = round(outflow × 10000 ÷ income), 2500 = 25% (null without income); peak = the month with the largest share; averageShareBps = sum of outflows ÷ sum of income over the months with known income. " +
  "goalDelays[] = for each goal with an active monthly contribution ('pay yourself first'): monthsToGoalBefore = ⌈remaining ÷ contribution⌉, monthsToGoalAfter = ⌈(remaining + totalCost) ÷ contribution⌉, monthsDelayed = after − before — how much later the goal is reached had the purchase money gone to it; remaining = target − saved, the goal's own counter. reasons[] say it in words.";

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const currencyCodeInput = z.string().regex(/^[A-Za-z]{3}$/, "Use a 3-letter ISO 4217 code");

/**
 * Account by name, with no fallback. `resolveAccount` defaults to the first
 * account when nothing matches, which is right for "add an expense" but wrong
 * here: an item's account decides whether it settles on a card's cycles, so a
 * typo must fail loudly instead of quietly projecting onto another account.
 */
export async function resolveNamedAccount(userId: string, name: string) {
  const accounts = (await listAccounts(userId)).filter((a) => !a.isArchived);
  const h = name.toLowerCase();
  const account =
    accounts.find((a) => a.name.toLowerCase() === h) ??
    accounts.find((a) => a.name.toLowerCase().includes(h));
  if (!account) throw new Error(`No account matching "${name}".`);
  return account;
}

export function formatMajor(amount: number, currency: string) {
  return formatMoney(majorToMinor(amount, currency), currency);
}

