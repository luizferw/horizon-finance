import type { Metadata } from "next";
import { addDays } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { formatDayHeading, formatMonthName, formatMonthYear } from "@/lib/format";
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
import { getCommitmentsByMonth, type BudgetEstimateRow, type DueRow } from "@/modules/commitments/queries";
import { MonthSummaryCard, type MonthSummary } from "./month-summary";
import { BudgetsToggleProvider, WhenBudgets } from "./budgets-toggle";

export const metadata: Metadata = { title: "Commitments" };

/** How many months the page stacks, this one included. */
const MONTHS = 6;

/**
 * Commitments, laid out like Activity: the next six months one under the
 * other, each grouped by day — late bills, bills, card statements and
 * recurring payments, from one forecast run — with its own totals card beside
 * it. Budget estimates are not owed, so they only join the lists and the
 * totals while the page's switch is on (`?budgets=1` on load). The figures are
 * `getCommitmentsByMonth`'s, the same the MCP `get_commitments_by_month` tool
 * returns.
 */
export default async function CommitmentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const withBudgets = params.budgets === "1";
  const [settings, { today, currencyCode: currency, months }] = await Promise.all([
    getUserSettings(user.id),
    getCommitmentsByMonth(user.id, MONTHS),
  ]);
  const yesterday = addDays(today, -1);

  const sections = months.map((commitments) => {
    const { month, rows, budgets } = commitments;
    // Grouped by day like Activity; late rows head the month under their own label.
    const groups = new Map<string, DueRow[]>();
    for (const row of rows) {
      const key = row.overdue ? "late" : row.dueDate;
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    const summary: MonthSummary = {
      month,
      monthName: formatMonthName(`${month}-01`),
      isThisMonth: commitments.isThisMonth,
      committedMinor: commitments.committedMinor,
      budgetsMinor: commitments.budgetsMinor,
      receivableMinor: commitments.receivableMinor,
      toPay: commitments.toPay,
    };
    return { month, groups, budgets, summary };
  });

  return (
    <BudgetsToggleProvider initial={withBudgets}>
      <div className="flex flex-col gap-6 lg:gap-8">
        {sections.map(({ month, groups, budgets, summary }) => (
          <section
            key={month}
            aria-label={summary.monthName}
            className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-x-4 lg:gap-y-2"
          >
            <h2 className="px-1 text-heading text-ink lg:col-span-2 lg:px-0">
              {summary.isThisMonth ? summary.monthName : formatMonthYear(`${month}-01`)}
            </h2>
            {/* Sticky inside this month's row only: it stays beside the month while it is read, then leaves with it. */}
            <div className="min-w-0 lg:sticky lg:top-6 lg:order-2">
              <MonthSummaryCard summary={summary} currency={currency} locale={settings.locale} />
            </div>
            <div className="min-w-0 lg:order-1">
              {groups.size === 0 && budgets.length === 0 ? (
                <EmptyMonth monthName={summary.monthName} />
              ) : groups.size === 0 ? (
                // Only budget estimates this month: nothing to show while they are off.
                <>
                  <WhenBudgets when="off">
                    <EmptyMonth monthName={summary.monthName} />
                  </WhenBudgets>
                  <WhenBudgets when="on">
                    <div className="flex flex-col gap-[22px] rounded-[24px] bg-card p-[18px] lg:gap-4 lg:p-3">
                      <BudgetEstimates budgets={budgets} isThisMonth={summary.isThisMonth} currency={currency} locale={settings.locale} />
                    </div>
                  </WhenBudgets>
                </>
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
                    <WhenBudgets when="on">
                      <BudgetEstimates budgets={budgets} isThisMonth={summary.isThisMonth} currency={currency} locale={settings.locale} />
                    </WhenBudgets>
                  )}
                </div>
              )}
            </div>
          </section>
        ))}
      </div>
    </BudgetsToggleProvider>
  );
}

function EmptyMonth({ monthName }: { monthName: string }) {
  return (
    <p className="rounded-[24px] bg-card p-[18px] text-base text-ink-2">
      No bill or statement is expected in {monthName}.
    </p>
  );
}

/** A month's budget estimates, listed under its commitments while the page's switch is on. */
function BudgetEstimates({
  budgets,
  isThisMonth,
  currency,
  locale,
}: {
  budgets: BudgetEstimateRow[];
  isThisMonth: boolean;
  currency: string;
  locale: string;
}) {
  return (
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
                    {isThisMonth ? "Still expected this month" : "Expected in the month"}
                  </ListItemDescription>
                </ListItemContent>
                <ListItemTrailing>
                  <ListItemValue>
                    <FlowAmount signedMinor={-budget.amountMinor} currencyCode={currency} locale={locale} />
                  </ListItemValue>
                </ListItemTrailing>
              </ListItemLink>
            </ListItem>
          ))}
        </List>
      </div>
    </section>
  );
}
