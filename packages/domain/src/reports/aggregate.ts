/** Report aggregation helpers — pure functions over ledger rows. */

import { countsTowardLedger, type TransactionStatus, type TransactionType } from "../ledger";

export interface ReportTransaction {
  date: string;
  amountMinor: number;
  type: TransactionType;
  status: TransactionStatus;
  categoryId: string | null;
}

export interface MonthlyFlow {
  /** "yyyy-MM" */
  month: string;
  incomeMinor: number;
  expenseMinor: number;
  netMinor: number;
}

function monthKey(date: string): string {
  return date.slice(0, 7);
}

/** Income vs expense per month. Transfers and adjustments are excluded. */
export function monthlyFlows(transactions: ReportTransaction[]): MonthlyFlow[] {
  const months = new Map<string, { income: number; expense: number }>();
  for (const tx of transactions) {
    if (!countsTowardLedger(tx.status)) continue;
    if (tx.type !== "income" && tx.type !== "expense") continue;
    const key = monthKey(tx.date);
    const entry = months.get(key) ?? { income: 0, expense: 0 };
    if (tx.type === "income" && tx.amountMinor > 0) entry.income += tx.amountMinor;
    if (tx.type === "expense" && tx.amountMinor < 0) entry.expense += -tx.amountMinor;
    months.set(key, entry);
  }
  return [...months.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, { income, expense }]) => ({
      month,
      incomeMinor: income,
      expenseMinor: expense,
      netMinor: income - expense,
    }));
}

export interface CategorySpend {
  categoryId: string | null;
  spentMinor: number;
}

/** Absolute spending per category within an optional window. */
export function spendingByCategory(
  transactions: ReportTransaction[],
  start?: string,
  end?: string,
): CategorySpend[] {
  const byCategory = new Map<string | null, number>();
  for (const tx of transactions) {
    if (!countsTowardLedger(tx.status)) continue;
    if (tx.type !== "expense" || tx.amountMinor >= 0) continue;
    if (start && tx.date < start) continue;
    if (end && tx.date > end) continue;
    byCategory.set(tx.categoryId, (byCategory.get(tx.categoryId) ?? 0) + -tx.amountMinor);
  }
  return [...byCategory.entries()]
    .map(([categoryId, spentMinor]) => ({ categoryId, spentMinor }))
    .sort((a, b) => b.spentMinor - a.spentMinor);
}

export interface TagTotal {
  tagId: string;
  /** Money in: income rows, as a positive magnitude. */
  incomeMinor: number;
  /** Money out: expense rows, as a positive magnitude. */
  expenseMinor: number;
  /** incomeMinor − expenseMinor. */
  netMinor: number;
  /** Income and expense rows counted. */
  count: number;
}

/**
 * Income and expense per tag within an optional window, by the same rule as
 * `monthlyFlows`: only ledger rows, income counts its positive rows and expense
 * its negative ones, and transfers and adjustments are left out (a transfer
 * between your own accounts is neither, PRD R5). A row with several tags counts
 * in full in each, so tag totals do not add up to a grand total. Sorted by
 * expense, largest first, then by income.
 */
export function totalsByTag(
  transactions: Array<ReportTransaction & { tagIds: readonly string[] }>,
  start?: string,
  end?: string,
): TagTotal[] {
  const byTag = new Map<string, { income: number; expense: number; count: number }>();
  for (const tx of transactions) {
    if (!countsTowardLedger(tx.status)) continue;
    if (start && tx.date < start) continue;
    if (end && tx.date > end) continue;
    const income = tx.type === "income" && tx.amountMinor > 0 ? tx.amountMinor : 0;
    const expense = tx.type === "expense" && tx.amountMinor < 0 ? -tx.amountMinor : 0;
    if (income === 0 && expense === 0) continue;
    for (const tagId of new Set(tx.tagIds)) {
      const entry = byTag.get(tagId) ?? { income: 0, expense: 0, count: 0 };
      entry.income += income;
      entry.expense += expense;
      entry.count += 1;
      byTag.set(tagId, entry);
    }
  }
  return [...byTag.entries()]
    .map(([tagId, { income, expense, count }]) => ({
      tagId,
      incomeMinor: income,
      expenseMinor: expense,
      netMinor: income - expense,
      count,
    }))
    .sort((a, b) => b.expenseMinor - a.expenseMinor || b.incomeMinor - a.incomeMinor);
}

export interface NetWorthPoint {
  date: string;
  netWorthMinor: number;
}

/**
 * Net worth series from per-account daily balance snapshots. For each date in
 * the union of snapshot dates, carry the latest known balance per account
 * forward, then sum.
 */
export function netWorthSeries(
  snapshots: Array<{ accountId: string; date: string; balanceMinor: number }>,
): NetWorthPoint[] {
  const dates = [...new Set(snapshots.map((s) => s.date))].sort();
  const byAccount = new Map<string, Array<{ date: string; balanceMinor: number }>>();
  for (const snap of snapshots) {
    const list = byAccount.get(snap.accountId) ?? [];
    list.push(snap);
    byAccount.set(snap.accountId, list);
  }
  for (const list of byAccount.values()) {
    list.sort((a, b) => (a.date < b.date ? -1 : 1));
  }

  const cursors = new Map<string, number>();
  const lastKnown = new Map<string, number>();
  return dates.map((date) => {
    let total = 0;
    for (const [accountId, list] of byAccount) {
      let cursor = cursors.get(accountId) ?? 0;
      while (cursor < list.length && list[cursor]!.date <= date) {
        lastKnown.set(accountId, list[cursor]!.balanceMinor);
        cursor += 1;
      }
      cursors.set(accountId, cursor);
      total += lastKnown.get(accountId) ?? 0;
    }
    return { date, netWorthMinor: total };
  });
}
