import type { Metadata } from "next";
import { addDays, monthRange, todayIso } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { formatDayHeading, formatMoney, formatMonthName, formatMonthYear } from "@/lib/format";
import { buildUserForecastDetailed } from "@/modules/finance/queries";
import { listBills } from "@/modules/bills/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { CategoryAvatar } from "@/components/horizon/kit";
import { DueList } from "@/components/plan/due-list";
import {
  List,
  ListItem,
  ListItemContent,
  ListItemDescription,
  ListItemLeading,
  ListItemLink,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "@/components/horizon/list";
import { FlowAmount } from "@/components/horizon/flow-amount";
import { budgetEstimatesIn, dueThisMonth, type DueRow } from "../plan-data";
import { MonthSummaryPanel, type MonthSummary } from "./month-summary";

export const metadata: Metadata = { title: "Commitments" };

/** How many months the page stacks, this one included. */
const MONTHS = 6;

function addMonths(month: string, count: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year!, monthNumber! - 1 + count, 1));
  return date.toISOString().slice(0, 7);
}

/**
 * Commitments, laid out like Activity: the next six months one under the
 * other, each grouped by day — late bills, bills, card statements and
 * recurring payments, from one forecast run. Beside them, the totals of the
 * month being read stay in view. Budget estimates are not owed, so they only
 * join the lists and the totals when asked for (`?budgets=1`).
 */
export default async function CommitmentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const today = todayIso();
  const thisMonth = today.slice(0, 7);
  const months = Array.from({ length: MONTHS }, (_unused, index) => addMonths(thisMonth, index));
  const withBudgets = params.budgets === "1";
  const horizonEnd = monthRange(`${months[months.length - 1]}-01`).end;

  const [settings, bills, detailed] = await Promise.all([
    getUserSettings(user.id),
    listBills(user.id),
    buildUserForecastDetailed(user.id, Math.max(1, Math.round((Date.parse(horizonEnd) - Date.parse(today)) / 86_400_000))),
  ]);
  const currency = settings.currencyCode;

  const all = dueThisMonth({
    bills,
    forecast: detailed.forecast,
    labels: detailed.labels,
    today,
    currencyCode: currency,
    until: horizonEnd,
  });
  const yesterday = addDays(today, -1);

  const sections = months.map((month) => {
    // Late bills belong to the month in front of you.
    const rows = all.filter((row) => (row.overdue ? thisMonth : row.dueDate.slice(0, 7)) === month);
    const committedMinor = rows.filter((row) => !row.incoming).reduce((total, row) => total + row.amountMinor, 0);
    const receivableMinor = rows.filter((row) => row.incoming).reduce((total, row) => total + row.amountMinor, 0);
    const budgets = withBudgets
      ? budgetEstimatesIn(detailed.forecast, detailed.budgetConsumption.budgetNames, month)
      : [];
    const budgetsMinor = budgets.reduce((total, budget) => total + budget.amountMinor, 0);
    // Grouped by day like Activity; late rows head the month under their own label.
    const groups = new Map<string, DueRow[]>();
    for (const row of [...rows].sort((left, right) => left.dueDate.localeCompare(right.dueDate))) {
      const key = row.overdue ? "late" : row.dueDate;
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    const summary: MonthSummary = {
      month,
      monthName: formatMonthName(`${month}-01`),
      isThisMonth: month === thisMonth,
      totalMinor: committedMinor + budgetsMinor,
      budgetsMinor,
      receivableMinor,
      toPay: rows.filter((row) => !row.incoming).length,
    };
    return { month, groups, budgets, summary };
  });

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-4">
      <div className="min-w-0 lg:sticky lg:top-6 lg:order-2">
        <MonthSummaryPanel
          summaries={sections.map((section) => section.summary)}
          withBudgets={withBudgets}
          budgetsHref={withBudgets ? "/plan/commitments" : "/plan/commitments?budgets=1"}
          currency={currency}
          locale={settings.locale}
        />
      </div>

      <div className="flex min-w-0 flex-col gap-6 lg:order-1">
        {sections.map(({ month, groups, budgets, summary }) => (
          <section key={month} data-commitments-month={month} aria-label={summary.monthName} className="flex flex-col gap-2 scroll-mt-6">
            <div className="flex items-baseline justify-between gap-3 px-1 lg:px-0">
              <h2 className="text-heading text-ink">
                {summary.isThisMonth ? summary.monthName : formatMonthYear(`${month}-01`)}
              </h2>
              {/* On a phone the totals panel does not follow the scroll, so each month carries its own. */}
              <span className="font-amount text-base font-semibold tabular-nums text-ink-2 lg:hidden">
                {formatMoney(summary.totalMinor, currency, { locale: settings.locale })}
              </span>
            </div>
            {groups.size === 0 && budgets.length === 0 ? (
              <p className="rounded-[24px] bg-card p-[18px] text-base text-ink-2">
                No bill or statement is expected in {summary.monthName}.
              </p>
            ) : (
              <div className="flex flex-col gap-[22px] rounded-[24px] bg-card p-[18px] lg:gap-4 lg:p-3">
                {[...groups].map(([day, dayRows]) => (
                  <section key={day} className="flex flex-col gap-1">
                    <h3 className="pb-1 text-[13px] font-medium text-ink-3 lg:px-3">
                      {day === "late" ? "Late" : formatDayHeading(day, today, yesterday)}
                    </h3>
                    <div className="lg:px-3">
                      <DueList rows={dayRows} today={today} locale={settings.locale} />
                    </div>
                  </section>
                ))}
                {budgets.length > 0 && (
                  <section className="flex flex-col gap-1">
                    <h3 className="pb-1 text-[13px] font-medium text-ink-3 lg:px-3">Budgets · estimate</h3>
                    <div className="lg:px-3">
                      <List>
                        {budgets.map((budget) => (
                          <ListItem key={budget.budgetId}>
                            <ListItemLink href="/plan/budgets">
                              <ListItemLeading>
                                <CategoryAvatar seed={budget.name} />
                              </ListItemLeading>
                              <ListItemContent>
                                <ListItemTitle>{budget.name}</ListItemTitle>
                                <ListItemDescription>
                                  {summary.isThisMonth ? "Still expected this month" : "Expected in the month"}
                                </ListItemDescription>
                              </ListItemContent>
                              <ListItemTrailing>
                                <ListItemValue>
                                  <FlowAmount signedMinor={-budget.amountMinor} currencyCode={currency} locale={settings.locale} />
                                </ListItemValue>
                              </ListItemTrailing>
                            </ListItemLink>
                          </ListItem>
                        ))}
                      </List>
                    </div>
                  </section>
                )}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
