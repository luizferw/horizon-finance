import "server-only";
import { daysBetween, monthRange, todayIso } from "@horizon/domain";
import { BUDGET_ESTIMATE_SOURCE } from "@horizon/forecast";
import { listBills } from "@/modules/bills/queries";
import { buildUserForecastDetailed, type UserForecast } from "@/modules/finance/queries";
import { getUserSettings } from "@/modules/settings/queries";

/**
 * Commitments' read model: what is still to pay (and bills to receive), month
 * by month, composed only from the forecast run and the bills — each figure is
 * one the engine or a query already decided, picked out and summed per month.
 * Today, the Commitments screen and the MCP `get_commitments_by_month` tool all
 * read it, so they can never disagree.
 */

export type BillView = Awaited<ReturnType<typeof listBills>>[number];

/** Bills in the order a person deals with them: late, due soon, upcoming, paused. */
export function orderBills(bills: BillView[]): BillView[] {
  const rank = { overdue: 0, due_soon: 1, upcoming: 2, inactive: 3 } as const;
  return [...bills].sort(
    (a, b) =>
      rank[a.state] - rank[b.state] || a.bill.nextDueDate.localeCompare(b.bill.nextDueDate),
  );
}

/** One thing still to pay or receive this month: a bill, a card statement or a recurring expense. */
export interface DueRow {
  key: string;
  title: string;
  kind: "bill" | "statement" | "recurring" | "other";
  dueDate: string;
  /** Positive: what leaves the account (or, when `incoming`, what arrives). */
  amountMinor: number;
  /** Money to receive (a bill to receive), not to pay. */
  incoming: boolean;
  currencyCode: string;
  overdue: boolean;
  /** Where the row is managed. */
  href: string;
  /** The bill's category, for the row's avatar; null for a statement. */
  category: { name: string; color: string | null } | null;
}

/** A card statement's engine label is "Fatura <card>"; the app speaks English. */
export function eventLabel(label: string | undefined, sourceType: string): string {
  if (!label) return sourceType.replace(/_/g, " ");
  return label.startsWith("Fatura ") ? `${label.slice("Fatura ".length)} statement` : label;
}

/**
 * Everything still to pay — and every bill still to receive — before the month
 * ends (or `until`), one list for Today and Commitments so they can never
 * disagree: bills already late (the forecast starts
 * today, so a missed due date is not in it) and then every outflow the
 * forecast run carries up to the last day of the month — bills, card
 * statements and recurring expenses. Budget estimates are an assumption, not
 * something owed, and a transfer between your own accounts is not a payment.
 *
 * Takes the engine's own run (`buildUserForecastDetailed` with a horizon that
 * reaches the month's end) rather than building one, so a screen that already
 * has it doesn't pay for a second.
 */
export function dueThisMonth({
  bills,
  forecast,
  labels,
  today,
  currencyCode,
  until,
}: {
  bills: BillView[];
  forecast: UserForecast["forecast"];
  labels: UserForecast["labels"];
  today: string;
  currencyCode: string;
  /** Last day included; the end of this month unless given. */
  until?: string;
}): DueRow[] {
  const monthEnd = until ?? monthRange(today).end;
  const late: DueRow[] = orderBills(bills)
    .filter((view) => view.state === "overdue")
    .map(({ bill }) => ({
      key: `late:${bill.id}:${bill.nextDueDate}`,
      title: bill.name,
      kind: "bill",
      dueDate: bill.nextDueDate,
      amountMinor: bill.expectedAmountMinor,
      incoming: bill.direction === "receivable",
      currencyCode: bill.currencyCode,
      overdue: true,
      href: "/plan/bills",
      category: bill.category ? { name: bill.category.name, color: bill.category.color } : null,
    }));
  const categoryOfBill = new Map(
    bills.map(({ bill }) => [bill.id, bill.category ? { name: bill.category.name, color: bill.category.color } : null]),
  );
  const ahead: DueRow[] = forecast.events
    .filter(
      (event) =>
        event.expectedAt <= monthEnd &&
        (event.amountMinor < 0 || event.sourceType === "bill") &&
        event.sourceType !== BUDGET_ESTIMATE_SOURCE &&
        event.sourceType !== "transfer",
    )
    .map((event) => {
      const kind: DueRow["kind"] =
        event.sourceType === "bill"
          ? "bill"
          : event.sourceType === "card_statement"
            ? "statement"
            : event.sourceType.startsWith("recurring")
              ? "recurring"
              : "other";
      // "statement:<cardId>:<month>" — the card the statement belongs to;
      // "recurring:bill:<billId>:<date>" — the bill.
      const cardId = kind === "statement" ? event.logicalKey.split(":")[1] : undefined;
      const billId = kind === "bill" ? event.logicalKey.split(":")[2] : undefined;
      return {
        key: event.logicalKey,
        title: eventLabel(labels.get(event.logicalKey), event.sourceType),
        kind,
        dueDate: event.expectedAt,
        amountMinor: Math.abs(event.amountMinor),
        incoming: event.amountMinor > 0,
        currencyCode,
        overdue: false,
        href:
          kind === "statement" && cardId
            ? `/plan/cards/${cardId}`
            : "/plan/bills",
        category: (billId && categoryOfBill.get(billId)) || null,
      };
    });
  return [...late, ...ahead];
}

/** What a budget is still expected to take out of the accounts in a month. */
export interface BudgetEstimateRow {
  budgetId: string;
  name: string;
  amountMinor: number;
}

/**
 * The forecast's budget estimates leaving in `month`, one row per budget. By
 * the month the money leaves (a card share lands on its statement's due date),
 * so the total is `get_budget_forecast`'s `estimatedVariableMinor`.
 */
export function budgetEstimatesIn(
  forecast: UserForecast["forecast"],
  budgetNames: ReadonlyMap<string, string>,
  month: string,
): BudgetEstimateRow[] {
  const totals = new Map<string, number>();
  for (const event of forecast.events) {
    if (event.sourceType !== BUDGET_ESTIMATE_SOURCE || !event.expectedAt.startsWith(month)) continue;
    // "budget:<budgetId>:<month>:…"
    const budgetId = event.logicalKey.split(":")[1]!;
    totals.set(budgetId, (totals.get(budgetId) ?? 0) - event.amountMinor);
  }
  return [...totals]
    .map(([budgetId, amountMinor]) => ({ budgetId, name: budgetNames.get(budgetId) ?? "Budget", amountMinor }))
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

/** Days from today to the last day of this month, at least one. */
export function daysToMonthEnd(today: string): number {
  return Math.max(1, daysBetween(today, monthRange(today).end));
}

/** One month of Commitments, as the screen lists it and its card totals it. */
export interface CommitmentMonth {
  /** `YYYY-MM`. */
  month: string;
  isThisMonth: boolean;
  /** Late bills (in the current month only) first, then by due date. */
  rows: DueRow[];
  /** The forecast's budget estimates leaving in the month, largest first. Not owed. */
  budgets: BudgetEstimateRow[];
  /** Sum of the rows to pay (not `incoming`). Budgets are never in it. */
  committedMinor: number;
  /** Sum of `budgets`. */
  budgetsMinor: number;
  /** Sum of the rows to receive (`incoming`). */
  receivableMinor: number;
  /** How many rows are to pay. */
  toPay: number;
}

function addMonths(month: string, count: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year!, monthNumber! - 1 + count, 1)).toISOString().slice(0, 7);
}

/**
 * The next `count` months (this one included) of commitments, from one
 * forecast run reaching the end of the last month. A late bill belongs to the
 * current month. Budget estimates are computed for every month but kept apart
 * from `committedMinor`: whether they count is the reader's choice.
 */
export async function getCommitmentsByMonth(
  userId: string,
  count = 6,
): Promise<{ today: string; currencyCode: string; months: CommitmentMonth[] }> {
  const today = todayIso();
  const thisMonth = today.slice(0, 7);
  const months = Array.from({ length: count }, (_unused, index) => addMonths(thisMonth, index));
  const horizonEnd = monthRange(`${months[months.length - 1]}-01`).end;

  const [settings, bills, detailed] = await Promise.all([
    getUserSettings(userId),
    listBills(userId),
    buildUserForecastDetailed(userId, Math.max(1, daysBetween(today, horizonEnd))),
  ]);
  const all = dueThisMonth({
    bills,
    forecast: detailed.forecast,
    labels: detailed.labels,
    today,
    currencyCode: settings.currencyCode,
    until: horizonEnd,
  });

  return {
    today,
    currencyCode: settings.currencyCode,
    months: months.map((month) => {
      const rows = all
        .filter((row) => (row.overdue ? thisMonth : row.dueDate.slice(0, 7)) === month)
        .sort((left, right) => Number(right.overdue) - Number(left.overdue) || left.dueDate.localeCompare(right.dueDate));
      const budgets = budgetEstimatesIn(detailed.forecast, detailed.budgetConsumption.budgetNames, month);
      const toPayRows = rows.filter((row) => !row.incoming);
      return {
        month,
        isThisMonth: month === thisMonth,
        rows,
        budgets,
        committedMinor: toPayRows.reduce((total, row) => total + row.amountMinor, 0),
        budgetsMinor: budgets.reduce((total, budget) => total + budget.amountMinor, 0),
        receivableMinor: rows.filter((row) => row.incoming).reduce((total, row) => total + row.amountMinor, 0),
        toPay: toPayRows.length,
      };
    }),
  };
}

