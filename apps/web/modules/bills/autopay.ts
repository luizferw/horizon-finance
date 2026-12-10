"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { automationRuleActions, automationRules, bills, db } from "@horizon/db";
import { requireUser } from "@/lib/session";
import { ApiError } from "@/modules/shared/api";
import { createRuleCore, deleteRuleCore, updateRuleCore } from "@/modules/rules/core";
import { executeStoredRule } from "@/modules/rules/engine";

/**
 * A bill's auto-pay is an ordinary automation rule — "description contains
 * <text> → link bill <id>" — so it lives on the Automations screen, runs on
 * every Open Finance import like any other rule, and keeps its run history.
 * The bill form only spares the user from writing that rule by hand; the
 * `link_bill` action does the paying (`settleBillFromRowsCore`).
 */

const autoPayTextSchema = z
  .string()
  .trim()
  .max(120, "Keep it under 120 characters")
  .nullish()
  .transform((value) => (value ? value : null));

/** The rules that auto-pay one bill: a `link_bill` action pointing at it. */
async function autoPayRuleIds(userId: string, billId: string): Promise<string[]> {
  const rows = await db
    .select({ id: automationRules.id })
    .from(automationRules)
    .innerJoin(automationRuleActions, eq(automationRuleActions.ruleId, automationRules.id))
    .where(
      and(
        eq(automationRules.userId, userId),
        eq(automationRuleActions.type, "link_bill"),
        eq(automationRuleActions.value, billId),
      ),
    );
  return [...new Set(rows.map((row) => row.id))];
}

/**
 * Turn a bill's auto-pay on (or change its text), or off with an empty text.
 * On, it writes the rule and runs it once over the ledger, so a payment that
 * already synced settles right away. Returns the occurrences that run settled.
 */
export async function setBillAutoPayCore(
  userId: string,
  billId: string,
  text: string | null | undefined,
): Promise<{ settled: number }> {
  const value = autoPayTextSchema.parse(text);
  const bill = await db.query.bills.findFirst({
    where: and(eq(bills.id, billId), eq(bills.userId, userId)),
  });
  if (!bill) throw new ApiError(404, "not_found", "Bill not found.");

  const existing = await autoPayRuleIds(userId, billId);
  if (!value) {
    for (const id of existing) await deleteRuleCore(userId, id);
    return { settled: 0 };
  }

  const definition = {
    name: `Auto-pay ${bill.name}`.slice(0, 120),
    description: `Marks "${bill.name}" paid with the transaction whose description contains "${value}".`.slice(0, 500),
    matchAll: true,
    runOnImport: true,
    conditions: [{ field: "description_contains" as const, value }],
    actions: [{ type: "link_bill" as const, value: billId }],
  };
  const [keep, ...extra] = existing;
  for (const id of extra) await deleteRuleCore(userId, id);
  const ruleId = keep
    ? (await updateRuleCore(userId, keep, definition)).id
    : (await createRuleCore(userId, definition)).id;

  const { applied } = await executeStoredRule(userId, ruleId, "manual");
  return { settled: applied };
}

export async function setBillAutoPay(billId: string, text: string | null) {
  const user = await requireUser();
  const result = await setBillAutoPayCore(user.id, billId, text);
  revalidatePath("/plan/bills");
  revalidatePath("/automations");
  revalidatePath("/overview");
  return result;
}
