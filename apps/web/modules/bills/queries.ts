import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { automationRuleActions, automationRuleConditions, automationRules, bills, db } from "@horizon/db";
import { billState, daysBetween, todayIso, type BillState } from "@horizon/domain";

export interface BillWithState {
  bill: typeof bills.$inferSelect & {
    account: { id: string; name: string } | null;
    category: { id: string; name: string; color: string | null } | null;
  };
  state: BillState;
  daysUntilDue: number;
}

/** Every bill still in play. A completed one-off bill (paid) is left out for good. */
export async function listBills(userId: string): Promise<BillWithState[]> {
  const rows = await db.query.bills.findMany({
    where: and(eq(bills.userId, userId), isNull(bills.completedAt)),
    with: {
      account: { columns: { id: true, name: true } },
      category: { columns: { id: true, name: true, color: true } },
    },
    orderBy: [asc(bills.nextDueDate)],
  });
  const today = todayIso();
  return rows.map((bill) => ({
    bill,
    state: billState(bill, today),
    daysUntilDue: daysBetween(today, bill.nextDueDate),
  }));
}

/** Active bills due in the next `days` days, plus anything overdue. */
export async function getUpcomingBills(
  userId: string,
  days = 14,
): Promise<BillWithState[]> {
  const all = await listBills(userId);
  return all.filter(
    ({ bill, state, daysUntilDue }) =>
      bill.isActive && (state === "overdue" || daysUntilDue <= days),
  );
}

export async function getBill(userId: string, id: string) {
  return db.query.bills.findFirst({
    where: and(eq(bills.id, id), eq(bills.userId, userId)),
    with: { account: true, category: true },
  });
}

/**
 * Each bill's auto-pay text, by bill id: the "description contains" value of
 * the automation rule whose `link_bill` action points at it (see
 * `setBillAutoPayCore`). Bills without one are absent.
 */
export async function listBillAutoPayTexts(userId: string): Promise<Map<string, string>> {
  const rows = await db
    .select({
      billId: automationRuleActions.value,
      text: automationRuleConditions.value,
      field: automationRuleConditions.field,
    })
    .from(automationRules)
    .innerJoin(automationRuleActions, eq(automationRuleActions.ruleId, automationRules.id))
    .innerJoin(automationRuleConditions, eq(automationRuleConditions.ruleId, automationRules.id))
    .where(
      and(
        eq(automationRules.userId, userId),
        eq(automationRuleActions.type, "link_bill"),
        eq(automationRuleConditions.field, "description_contains"),
      ),
    );
  const out = new Map<string, string>();
  for (const row of rows) if (row.billId && !out.has(row.billId)) out.set(row.billId, row.text);
  return out;
}
