import Link from "next/link";
import type { GoalTrajectory } from "@/modules/future/queries";
import { formatDayMonth, formatMoney, formatMonthYear, formatWeekdayDay } from "@/lib/format";
import { Bar, BigNumber, Dot, ItemRow, KeyValue, Panel, Rule } from "@/components/horizon/kit";
import type { BillView, BudgetView, CardView } from "@/app/(app)/plan/plan-data";

/**
 * Plan's pieces, drawn the way frames 05–09 and D3 draw them. Every figure is
 * passed in as the query or engine produced it; these only format and lay out.
 */

type Money = (minor: number, currency: string) => string;

export function moneyIn(locale: string): Money {
  return (minor, currency) => formatMoney(minor, currency, { locale });
}

function cardStatusLine(card: CardView): string {
  if (card.open) {
    const closed = card.lastClosed?.status === "paid" ? "Paid" : "Open";
    return closed === "Paid"
      ? `Paid · next closes ${formatDayMonth(card.open.closesAt)}`
      : `Open · closes ${formatDayMonth(card.open.closesAt)}`;
  }
  return card.lastClosed ? `Closed · due ${formatDayMonth(card.lastClosed.dueAt)}` : "No statement yet";
}

/** Frame 05: one card, its open statement as the big number. */
export function CardPanel({ card, money }: { card: CardView; money: Money }) {
  return (
    <Panel as="article" className="gap-3">
      <Link href={`/plan/cards/${card.id}`} className="-m-1 flex flex-col gap-3 rounded-[20px] p-1 outline-none focus-visible:outline-2 focus-visible:outline-ink">
        <div className="flex items-center justify-between gap-3">
          <h2 className="truncate text-base font-semibold text-ink">{card.name}</h2>
          <span className="shrink-0 text-[13px] font-medium text-ink-3">{cardStatusLine(card)}</span>
        </div>
        <BigNumber>{money(card.open?.totalMinor ?? card.committedMinor, card.currencyCode)}</BigNumber>
      </Link>
      <div className="flex items-center justify-between gap-3 text-[13px] font-medium">
        <span className="text-ink-3">Limit used</span>
        <span className="text-ink-2 tnum">
          {money(card.committedMinor, card.currencyCode)} of {money(card.creditLimitMinor, card.currencyCode)}
        </span>
      </div>
      <Bar ratio={card.utilizationPercent / 100} label={`${card.utilizationPercent}% of the limit used`} />
      {(card.lastClosed || card.scheduledInstallmentsMinor > 0) && <Rule />}
      {card.lastClosed && (
        <>
          <KeyValue label="Closed statement" value={money(card.lastClosed.totalMinor, card.currencyCode)} />
          <KeyValue
            label={card.lastClosed.status === "paid" ? "Was due" : "Due"}
            value={formatWeekdayDay(card.lastClosed.dueAt)}
          />
        </>
      )}
      {card.scheduledInstallmentsMinor > 0 && (
        <KeyValue label="Instalments ahead" value={money(card.scheduledInstallmentsMinor, card.currencyCode)} />
      )}
    </Panel>
  );
}

/** D3: a card as one row with its limit bar. */
export function CardRow({ card, money }: { card: CardView; money: Money }) {
  // With an open statement, the closed one still owed rides along; without one
  // the status line already says when it's due.
  const due = card.open && card.lastClosed && card.lastClosed.status !== "paid"
    ? ` · ${money(card.lastClosed.totalMinor, card.currencyCode)} due ${formatDayMonth(card.lastClosed.dueAt)}`
    : "";
  return (
    <Link href={`/plan/cards/${card.id}`} className="flex flex-col gap-2 rounded-[16px] outline-none focus-visible:outline-2 focus-visible:outline-ink">
      <ItemRow
        title={card.name}
        subtitle={`${cardStatusLine(card)}${due}`}
        value={money(card.open?.totalMinor ?? card.committedMinor, card.currencyCode)}
      />
      <Bar ratio={card.utilizationPercent / 100} label={`${card.utilizationPercent}% of the limit used`} />
    </Link>
  );
}

function billSubtitle({ bill, state, daysUntilDue }: BillView, today: string): string {
  if (state === "inactive") return "Paused";
  if (state === "overdue") {
    const late = -daysUntilDue;
    return `${late} ${late === 1 ? "day" : "days"} late · ${formatDayMonth(bill.nextDueDate)}`;
  }
  // Paid this month and not due again yet: say when and from where.
  if (bill.lastPaidDate && bill.lastPaidDate.slice(0, 7) === today.slice(0, 7)) {
    return `Paid ${formatDayMonth(bill.lastPaidDate)}${bill.account ? ` · ${bill.account.name}` : ""}`;
  }
  return `Due ${formatWeekdayDay(bill.nextDueDate)}`;
}

/** Frame 08's row. */
export function BillRow({ view, today, money }: { view: BillView; today: string; money: Money }) {
  const paidThisMonth =
    view.state !== "overdue" && !!view.bill.lastPaidDate && view.bill.lastPaidDate.slice(0, 7) === today.slice(0, 7);
  return (
    <ItemRow
      title={view.bill.name}
      subtitle={
        <span className={view.state === "overdue" ? "text-ink" : undefined}>{billSubtitle(view, today)}</span>
      }
      value={money(view.bill.expectedAmountMinor, view.bill.currencyCode)}
      note={paidThisMonth ? "Paid" : undefined}
      muted={view.state === "inactive"}
    />
  );
}

/** Frame 06's budget: dot, name, spent; the bar in the category's colour. */
export function BudgetRow({ budget, money, compact = false }: { budget: BudgetView; money: Money; compact?: boolean }) {
  const color = budget.categories[0]?.color ?? null;
  const seed = budget.categories[0]?.name ?? null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <Dot color={color ?? (seed ? null : "ink")} seed={seed} />
          <span className="truncate text-base font-semibold text-ink">{budget.name}</span>
        </span>
        <span className="shrink-0 text-base font-semibold text-ink tnum">
          {compact
            ? `${money(budget.spentMinor, budget.currencyCode)} of ${money(budget.plannedMinor, budget.currencyCode)}`
            : money(budget.spentMinor, budget.currencyCode)}
        </span>
      </div>
      <Bar ratio={budget.ratio} color={color} seed={seed} label={`${budget.name}: ${Math.round(budget.ratio * 100)}% of the budget used`} />
      <div className="flex items-center justify-between gap-3 text-[13px] font-medium">
        {!compact && <span className="text-ink-3">of {money(budget.plannedMinor, budget.currencyCode)}</span>}
        <span className={budget.isOver ? "shrink-0 whitespace-nowrap text-ink" : "shrink-0 whitespace-nowrap text-ink-3"}>
          {!budget.hasPeriod
            ? "No plan set this month"
            : budget.isOver
              ? `${money(-budget.remainingMinor, budget.currencyCode)} over`
              : `${money(budget.remainingMinor, budget.currencyCode)} left`}
        </span>
      </div>
    </div>
  );
}

function goalNote(goal: GoalTrajectory, money: Money): string {
  switch (goal.status) {
    case "achieved":
      return "Reached";
    case "behind":
      return `Behind by ${money(goal.behindMinor, goal.currencyCode)}`;
    case "on_pace":
      return goal.targetDate ? `On pace for ${formatMonthYear(goal.targetDate)}` : "On pace";
    default:
      return goal.monthlyNeededMinor !== null && goal.targetDate
        ? `${money(goal.monthlyNeededMinor, goal.currencyCode)}/mo for ${formatMonthYear(goal.targetDate)}`
        : "No date set";
  }
}

/** Frame 09's goal: ink bar, progress and pace. */
export function GoalRow({ goal, money, compact = false }: { goal: GoalTrajectory; money: Money; compact?: boolean }) {
  const pct = Math.round(goal.ratio * 100);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          {compact && <Dot color="ink" />}
          <span className="truncate text-base font-semibold text-ink">{goal.name}</span>
        </span>
        <span className="shrink-0 text-base font-semibold text-ink tnum">{money(goal.currentMinor, goal.currencyCode)}</span>
      </div>
      <Bar ratio={goal.ratio} label={`${goal.name}: ${pct}% of the target`} />
      {compact ? (
        <p className="text-[13px] font-medium text-ink-3">
          of {money(goal.targetMinor, goal.currencyCode)} · {goalNote(goal, money).replace(/^./, (c) => c.toLowerCase())}
        </p>
      ) : (
        <div className="flex items-center justify-between gap-3 text-[13px] font-medium text-ink-3">
          <span>
            of {money(goal.targetMinor, goal.currencyCode)} · {pct}%
          </span>
          <span className={goal.status === "behind" ? "text-ink" : undefined}>{goalNote(goal, money)}</span>
        </div>
      )}
    </div>
  );
}
