import type { Metadata } from "next";
import { addDays, monthRange, todayIso } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { formatDayHeading, formatMoney, formatMonthName, formatMonthYear } from "@/lib/format";
import { buildUserForecastDetailed } from "@/modules/finance/queries";
import { listBills } from "@/modules/bills/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { BigNumber, CategoryAvatar, ChipLink, ChipRow, EmptyState, Panel, PanelLabel } from "@/components/horizon/kit";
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

export const metadata: Metadata = { title: "Commitments" };

/** How many months the chips offer, this one included. */
const MONTHS = 6;

function addMonths(month: string, count: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year!, monthNumber! - 1 + count, 1));
  return date.toISOString().slice(0, 7);
}

/**
 * Commitments, laid out like Activity but by month: what is still to leave
 * the accounts in the month picked — late bills, bills, card statements and
 * recurring payments, from the forecast run — grouped by day, with the month's
 * total committed and what is expected to come in. Budget estimates are not
 * owed, so they only join the list and the totals when asked for
 * (`?budgets=1`).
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
  const requested = typeof params.month === "string" ? params.month : thisMonth;
  const month = months.includes(requested) ? requested : thisMonth;
  const withBudgets = params.budgets === "1";
  const pageHref = (value: string, budgets: boolean) =>
    `/plan/commitments?month=${value}${budgets ? "&budgets=1" : ""}`;
  const horizonEnd = monthRange(`${months[months.length - 1]}-01`).end;

  const [settings, bills, detailed] = await Promise.all([
    getUserSettings(user.id),
    listBills(user.id),
    buildUserForecastDetailed(user.id, Math.max(1, Math.round((Date.parse(horizonEnd) - Date.parse(today)) / 86_400_000))),
  ]);
  const currency = settings.currencyCode;
  const money = (minor: number, code = currency) => formatMoney(minor, code, { locale: settings.locale });

  const all = dueThisMonth({
    bills,
    forecast: detailed.forecast,
    labels: detailed.labels,
    today,
    currencyCode: currency,
    until: horizonEnd,
  });
  // Late bills belong to the month in front of you.
  const inMonth = (row: DueRow) => (row.overdue ? thisMonth : row.dueDate.slice(0, 7)) === month;
  const rows = all.filter(inMonth);
  const committedMinor = rows.filter((row) => !row.incoming).reduce((total, row) => total + row.amountMinor, 0);
  const receivableMinor = rows.filter((row) => row.incoming).reduce((total, row) => total + row.amountMinor, 0);
  const toPay = rows.filter((row) => !row.incoming).length;
  const budgets = withBudgets
    ? budgetEstimatesIn(detailed.forecast, detailed.budgetConsumption.budgetNames, month)
    : [];
  const budgetsMinor = budgets.reduce((total, budget) => total + budget.amountMinor, 0);
  const totalMinor = committedMinor + budgetsMinor;

  // Grouped by day like Activity; late rows head the list under their own label.
  const groups = new Map<string, DueRow[]>();
  for (const row of [...rows].sort((left, right) => left.dueDate.localeCompare(right.dueDate))) {
    const key = row.overdue ? "late" : row.dueDate;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const yesterday = addDays(today, -1);

  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      <ChipRow label="Month" className="-mx-4 lg:mx-0">
        {months.map((value) => (
          <ChipLink key={value} href={pageHref(value, withBudgets)} selected={value === month} replace>
            {value === thisMonth ? formatMonthName(`${value}-01`) : formatMonthYear(`${value}-01`)}
          </ChipLink>
        ))}
      </ChipRow>

      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-4">
        <div className="min-w-0 lg:order-2">
          <Panel className="gap-2.5">
            <PanelLabel>
              {withBudgets ? "Committed and budgeted" : "Committed"} in {formatMonthName(`${month}-01`)}
              {month === thisMonth ? " · still to pay" : ""}
            </PanelLabel>
            <BigNumber>{money(totalMinor)}</BigNumber>
            <p className="text-base text-ink-2">
              {toPay} {toPay === 1 ? "commitment" : "commitments"} to pay
              {budgetsMinor > 0 && ` · ${money(budgetsMinor)} estimated from budgets`}
            </p>
            <div className="flex">
              <ChipLink href={pageHref(month, !withBudgets)} selected={withBudgets} replace>
                Include budgets
              </ChipLink>
            </div>
            {receivableMinor > 0 && (
              <dl className="mt-1 flex flex-col gap-1.5 border-t border-border pt-3 text-[15px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-2">To receive</dt>
                  <dd className="font-amount font-semibold tabular-nums">
                    <FlowAmount signedMinor={receivableMinor} currencyCode={currency} locale={settings.locale} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-2">Net</dt>
                  <dd className="font-amount font-semibold tabular-nums">
                    <FlowAmount signedMinor={receivableMinor - totalMinor} currencyCode={currency} locale={settings.locale} />
                  </dd>
                </div>
              </dl>
            )}
          </Panel>
        </div>

        <div className="min-w-0 lg:order-1">
          {rows.length === 0 && budgets.length === 0 ? (
            <EmptyState title="Nothing committed">
              No bill or statement is expected in {formatMonthName(`${month}-01`)}.
            </EmptyState>
          ) : (
            <div className="flex flex-col gap-[22px] rounded-[24px] bg-card p-[18px] lg:gap-4 lg:p-3">
              {[...groups].map(([day, dayRows]) => (
                <section key={day} className="flex flex-col gap-1">
                  <h2 className="pb-1 text-[13px] font-medium text-ink-3 lg:px-3">
                    {day === "late" ? "Late" : formatDayHeading(day, today, yesterday)}
                  </h2>
                  <div className="lg:px-3">
                    <DueList rows={dayRows} today={today} locale={settings.locale} />
                  </div>
                </section>
              ))}
              {budgets.length > 0 && (
                <section className="flex flex-col gap-1">
                  <h2 className="pb-1 text-[13px] font-medium text-ink-3 lg:px-3">Budgets · estimate</h2>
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
                                {month === thisMonth ? "Still expected this month" : "Expected in the month"}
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
        </div>
      </div>
    </div>
  );
}
