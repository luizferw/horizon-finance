import {
  addDays,
  addInterval,
  todayIso,
  daysBetween,
  type RecurrenceInterval,
} from "../shared/dates";

/**
 * A bill repeats on one of the ledger's intervals, or is `once`: a one-off
 * payment due on a single date, done when it is paid.
 */
export type BillRecurrence = RecurrenceInterval | "once";

export interface BillLike {
  nextDueDate: string;
  recurrence: BillRecurrence;
  isActive: boolean;
}

export type BillState = "overdue" | "due_soon" | "upcoming" | "inactive";

export function billState(bill: BillLike, today = todayIso()): BillState {
  if (!bill.isActive) return "inactive";
  if (bill.nextDueDate < today) return "overdue";
  if (daysBetween(today, bill.nextDueDate) <= 7) return "due_soon";
  return "upcoming";
}

/** Roll the due date forward until it is >= today (used after marking paid). */
export function rollDueDateForward(bill: BillLike, today = todayIso()): string {
  // A one-off bill has no later date to roll to.
  if (bill.recurrence === "once") return bill.nextDueDate;
  let next = bill.nextDueDate;
  while (next < today) {
    next = addInterval(next, bill.recurrence);
  }
  return next;
}

/**
 * Advance exactly one period (used when the current cycle is paid). A one-off
 * bill keeps its date: paying it completes it instead of rolling it forward.
 */
export function advanceOnePeriod(bill: BillLike): string {
  if (bill.recurrence === "once") return bill.nextDueDate;
  return addInterval(bill.nextDueDate, bill.recurrence);
}

/**
 * Does a transaction look like a payment for this bill? Same direction
 * (outflow), amount within `tolerance` (default 15%), date within ±10 days
 * of the due date.
 */
export function matchesBillPayment(
  bill: { expectedAmountMinor: number; nextDueDate: string },
  tx: { amountMinor: number; date: string },
  tolerance = 0.15,
): boolean {
  if (tx.amountMinor >= 0) return false;
  const paid = Math.abs(tx.amountMinor);
  const expected = Math.abs(bill.expectedAmountMinor);
  if (expected === 0) return false;
  const withinAmount = Math.abs(paid - expected) / expected <= tolerance;
  const withinDate = Math.abs(daysBetween(bill.nextDueDate, tx.date)) <= 10;
  return withinAmount && withinDate;
}

const HALF_PERIOD_DAYS: Record<BillLike["recurrence"], number> = {
  weekly: 3,
  monthly: 15,
  quarterly: 45,
  yearly: 180,
  // No period to halve; a one-off charge a couple of weeks early is still it.
  once: 15,
};

/**
 * The dates a payment of the bill's current occurrence can carry: from half a
 * period before its due date (a subscription charged a few days early) up to
 * today (one paid late), and never on or before the last payment. Null when
 * that range is empty — the occurrence is too far ahead to have been paid.
 */
export function billPaymentWindow(
  bill: Pick<BillLike, "nextDueDate" | "recurrence"> & { lastPaidDate?: string | null },
  today: string,
): { from: string; to: string } | null {
  let from = addDays(bill.nextDueDate, -HALF_PERIOD_DAYS[bill.recurrence]);
  if (bill.lastPaidDate && bill.lastPaidDate >= from) from = addDays(bill.lastPaidDate, 1);
  return from <= today ? { from, to: today } : null;
}
