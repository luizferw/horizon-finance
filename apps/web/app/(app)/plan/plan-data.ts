import "server-only";
import { listBills } from "@/modules/bills/queries";
import { listBudgetsWithProgress } from "@/modules/budgets/queries";
import { daysBetween, monthRange } from "@horizon/domain";
import { BUDGET_ESTIMATE_SOURCE } from "@horizon/forecast";
import { getCardStatement, listCreditCards, type UserForecast } from "@/modules/finance/queries";

/**
 * Plan's read models, composed only from existing queries: each figure is one
 * the engine or a query already decided, picked out for display.
 */

export interface CardView {
  id: string;
  name: string;
  currencyCode: string;
  creditLimitMinor: number;
  committedMinor: number;
  /** 0–100, as `listCreditCards` reports it. */
  utilizationPercent: number;
  scheduledInstallmentsMinor: number;
  open: { totalMinor: number; closesAt: string; dueAt: string } | null;
  lastClosed: { totalMinor: number; dueAt: string; status: string } | null;
}

export async function loadCardViews(userId: string): Promise<CardView[]> {
  const cards = await listCreditCards(userId);
  const statements = await Promise.all(cards.map((card) => getCardStatement(userId, card.id)));
  return cards.map((card, i) => {
    const cycles = statements[i]?.cycles ?? [];
    // The statement open now is the open one that closes first; later months
    // already carry instalments but aren't being spent in yet.
    const open =
      cycles
        .filter((cycle) => cycle.status === "open")
        .sort((a, b) => a.closesAt.localeCompare(b.closesAt))[0] ?? null;
    const lastClosed = cycles.find((cycle) => cycle.status !== "open") ?? null;
    return {
      id: card.id,
      name: card.name,
      currencyCode: card.currencyCode,
      creditLimitMinor: card.creditLimitMinor,
      committedMinor: card.committedMinor,
      utilizationPercent: card.utilizationPercent,
      scheduledInstallmentsMinor: card.scheduledInstallmentsMinor,
      open: open ? { totalMinor: open.totalMinor, closesAt: open.closesAt, dueAt: open.dueAt } : null,
      lastClosed: lastClosed
        ? { totalMinor: lastClosed.totalMinor, dueAt: lastClosed.dueAt, status: lastClosed.status }
        : null,
    };
  });
}

export type BillView = Awaited<ReturnType<typeof listBills>>[number];
export type BudgetView = Awaited<ReturnType<typeof listBudgetsWithProgress>>[number];

/** Bills in the order a person deals with them: late, due soon, upcoming, paused. */
export function orderBills(bills: BillView[]): BillView[] {
  const rank = { overdue: 0, due_soon: 1, upcoming: 2, inactive: 3 } as const;
  return [...bills].sort(
    (a, b) =>
      rank[a.state] - rank[b.state] || a.bill.nextDueDate.localeCompare(b.bill.nextDueDate),
  );
}

/** One thing still to pay this month: a bill, a card statement or a recurring expense. */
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
 * Everything still to pay before the month ends, one list for Today, Plan and
 * Forecast so they can never disagree: bills already late (the forecast starts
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
  includeIncoming = false,
}: {
  bills: BillView[];
  forecast: UserForecast["forecast"];
  labels: UserForecast["labels"];
  today: string;
  currencyCode: string;
  /** Last day included; the end of this month unless given. */
  until?: string;
  /** Also list bills to receive, marked `incoming` (Commitments only). */
  includeIncoming?: boolean;
}): DueRow[] {
  const monthEnd = until ?? monthRange(today).end;
  const late: DueRow[] = orderBills(bills)
    .filter(
      (view) => view.state === "overdue" && (includeIncoming || view.bill.direction !== "receivable"),
    )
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
        (event.amountMinor < 0 || (includeIncoming && event.sourceType === "bill")) &&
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

/** Days from today to the last day of this month, at least one. */
export function daysToMonthEnd(today: string): number {
  return Math.max(1, daysBetween(today, monthRange(today).end));
}
