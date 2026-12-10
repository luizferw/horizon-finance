import "server-only";
import { and, asc, eq, gt, gte, inArray, isNull, lt, lte } from "drizzle-orm";
import { bills, db, transactions } from "@horizon/db";
import { billPaymentWindow, todayIso } from "@horizon/domain";
import { LEDGER_STATUSES } from "@/modules/transactions/queries";
import { markBillPaidCore } from "./mutations";

/**
 * Mark a bill paid from rows an automation rule matched — the `link_bill`
 * action. Session-free.
 *
 * A rule only says "these rows are this bill's"; which occurrence each one
 * pays is decided here, the same way every time: the earliest matched row that
 * is still unlinked, money out (in, for money to receive), in the ledger, in the bill's currency, on its
 * account (when it has one) and inside the current occurrence's window
 * (`billPaymentWindow`) pays that occurrence through `markBillPaidCore` — the
 * one write path the "Mark paid" dialog uses, so nothing is ever inserted into
 * `transactions` (PRD R10). Then the next occurrence gets its turn, which lets a
 * bill several months behind catch up from one run over the ledger.
 *
 * Returns how many occurrences it settled. A row outside every window (an old
 * payment, a refund) is left alone rather than forced onto the wrong month.
 */
export async function settleBillFromRowsCore(
  userId: string,
  billId: string,
  transactionIds: string[],
): Promise<number> {
  if (transactionIds.length === 0) return 0;
  const today = todayIso();
  let settled = 0;

  // Bounded: one occurrence per pass, a year of a monthly bill at most.
  for (let pass = 0; pass < 12; pass++) {
    const bill = await db.query.bills.findFirst({
      where: and(eq(bills.id, billId), eq(bills.userId, userId)),
    });
    if (!bill || !bill.isActive) break;
    const window = billPaymentWindow(bill, today);
    if (!window) break;

    const [row] = await db.query.transactions.findMany({
      where: and(
        inArray(transactions.id, transactionIds),
        eq(transactions.userId, userId),
        isNull(transactions.deletedAt),
        isNull(transactions.billId),
        inArray(transactions.status, [...LEDGER_STATUSES]),
        bill.direction === "receivable" ? gt(transactions.amountMinor, 0) : lt(transactions.amountMinor, 0),
        eq(transactions.currencyCode, bill.currencyCode),
        gte(transactions.date, window.from),
        lte(transactions.date, window.to),
        bill.accountId ? eq(transactions.accountId, bill.accountId) : undefined,
      ),
      orderBy: [asc(transactions.date), asc(transactions.createdAt)],
      limit: 1,
      columns: { id: true },
    });
    if (!row) break;

    try {
      await markBillPaidCore(userId, { billId, transactionIds: [row.id] });
    } catch {
      // Already the payment of another bill: leave it for the dialog.
      break;
    }
    settled += 1;
  }
  return settled;
}
