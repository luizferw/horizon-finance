import Link from "next/link";
import type { GoalTrajectory } from "@/modules/future/queries";
import { formatDayMonth, formatMoney, formatMonthYear, formatWeekdayDay } from "@/lib/format";
import { Bar, BigNumber, CategoryAvatar, ItemRow, KeyValue, Panel, Rule } from "@/components/horizon/kit";
import {
  ListItemContent,
  ListItemDescription,
  ListItemLeading,
  ListItemNote,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "@/components/horizon/list";
import type { CardView } from "@/app/(app)/plan/plan-data";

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

/** What a budget row needs; `listBudgetsWithProgress` rows and the Budgets list's both fit. */
export interface BudgetRowData {
  name: string;
  plannedMinor: number;
  spentMinor: number;
  remainingMinor: number;
  ratio: number;
  isOver: boolean;
  hasPeriod: boolean;
  currencyCode: string;
  /** "Cash" or the card's name. */
  paidWithLabel?: string;
  categories: Array<{ name: string; color: string | null }>;
}

/**
 * Frame 06's budget as list-row parts — dot, name over its bar, what was
 * spent on the right — for a `ListItem` to hold, with or without actions.
 */
export function BudgetRow({ budget, money }: { budget: BudgetRowData; money: Money }) {
  const color = budget.categories[0]?.color ?? null;
  const seed = budget.categories[0]?.name ?? null;
  return (
    <>
      <ListItemLeading>
        <CategoryAvatar color={color} seed={seed} />
      </ListItemLeading>
      <ListItemContent className="gap-1.5">
        <ListItemTitle>{budget.name}</ListItemTitle>
        <Bar ratio={budget.ratio} color={color} seed={seed} label={`${budget.name}: ${Math.round(budget.ratio * 100)}% of the budget used`} />
        <ListItemDescription>
          of {money(budget.plannedMinor, budget.currencyCode)}
          {budget.paidWithLabel ? ` · ${budget.paidWithLabel}` : ""}
          {budget.categories.length > 1 ? ` · ${budget.categories.map((c) => c.name).join(", ")}` : ""}
        </ListItemDescription>
      </ListItemContent>
      <ListItemTrailing>
        <ListItemValue>{money(budget.spentMinor, budget.currencyCode)}</ListItemValue>
        <ListItemNote className={budget.isOver ? "text-ink" : undefined}>
          {!budget.hasPeriod
            ? "No plan this month"
            : budget.isOver
              ? `${money(-budget.remainingMinor, budget.currencyCode)} over`
              : `${money(budget.remainingMinor, budget.currencyCode)} left`}
        </ListItemNote>
      </ListItemTrailing>
    </>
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

/** Frame 09's goal as list-row parts: name over an ink bar, progress and pace under it, saved on the right. */
export function GoalRow({ goal, money }: { goal: GoalTrajectory; money: Money }) {
  const pct = Math.round(goal.ratio * 100);
  return (
    <>
      <ListItemLeading>
        <CategoryAvatar />
      </ListItemLeading>
      <ListItemContent className="gap-1.5">
        <ListItemTitle>{goal.name}</ListItemTitle>
        <Bar ratio={goal.ratio} label={`${goal.name}: ${pct}% of the target`} />
        <ListItemDescription className={goal.status === "behind" ? "text-ink" : undefined}>
          of {money(goal.targetMinor, goal.currencyCode)} · {pct}% · {goalNote(goal, money).replace(/^./, (c) => c.toLowerCase())}
        </ListItemDescription>
      </ListItemContent>
      <ListItemTrailing>
        <ListItemValue>{money(goal.currentMinor, goal.currencyCode)}</ListItemValue>
      </ListItemTrailing>
    </>
  );
}
