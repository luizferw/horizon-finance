import type { Metadata } from "next";
import Link from "next/link";
import { todayIso } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { formatDayMonth, formatLongDay, formatMoney, formatMonthName, formatWeekdayDay } from "@/lib/format";
import { getNetWorthSummary, listActiveAccounts } from "@/modules/accounts/queries";
import { getMonthSummary } from "@/modules/reports/queries";
import { listBudgetsWithProgress } from "@/modules/budgets/queries";
import { buildUserForecastDetailed, getSafeToSpend } from "@/modules/finance/queries";
import { listSyncRuns } from "@/modules/open-finance/queries";
import { listBills } from "@/modules/bills/queries";
import { daysToMonthEnd, dueThisMonth, eventLabel } from "@/app/(app)/plan/plan-data";
import { DueList } from "@/components/plan/due-list";
import { BudgetRow } from "@/components/plan/sections";
import { List, ListItem } from "@/components/horizon/list";
import { getUserSettings } from "@/modules/settings/queries";
import {
  BigNumber,
  EmptyState,
  KeyValue,
  Panel,
  PanelLabel,
  Rule,
  ScreenBody,
  ScreenHeader,
  quietPillClass,
  roundButtonClass,
} from "@/components/horizon/kit";
import { Marks } from "@/components/horizon/marks";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Today" };


export default async function TodayPage() {
  const user = await requireUser();
  const today = todayIso();
  // Today answers for the month you are in: how much is left to spend before
  // it ends, and what is still due in it. The last day of the month is the
  // horizon's end (at least one day ahead, so the 31st still has a tomorrow).
  const horizonDays = daysToMonthEnd(today);
  const monthName = formatMonthName(today);
  const [settings, accounts, safe, detailed, netWorth, month, budgets, syncRuns, bills] = await Promise.all([
    getUserSettings(user.id),
    listActiveAccounts(user.id),
    // The headline and its marks come from the same engine run the MCP
    // `get_safe_to_spend` tool and the Forecast screen read (PRD R6).
    getSafeToSpend(user.id, horizonDays),
    // Same horizon, for the event names the safe-to-spend view does not carry.
    buildUserForecastDetailed(user.id, horizonDays),
    getNetWorthSummary(user.id),
    getMonthSummary(user.id),
    listBudgetsWithProgress(user.id),
    listSyncRuns(user.id, 5),
    listBills(user.id),
  ]);
  const currency = settings.currencyCode;
  const locale = settings.locale;
  const money = (minor: number, signed = false) =>
    formatMoney(minor, currency, { locale, signDisplay: signed && minor > 0 ? "always" : "auto" });

  const header = (
    <ScreenHeader eyebrow={formatLongDay(today)} title="Today">
      <Link href="/plan?afford=1" className={cn(quietPillClass, "hidden lg:inline-flex")}>
        Can I afford?
      </Link>
      <Link href="/settings" aria-label="Settings" className={cn(roundButtonClass, "lg:hidden")}>
        <span aria-hidden className="size-1.5 rounded-full bg-ink-2" />
      </Link>
    </ScreenHeader>
  );

  if (accounts.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          title="No accounts yet"
          action={
            <Button asChild size="lg">
              <Link href="/settings/open-finance">Connect a bank</Link>
            </Button>
          }
        >
          Connect a bank through Open Finance and today&apos;s numbers fill in on the next sync.
        </EmptyState>
      </>
    );
  }

  const days = safe.forecast.days;
  const incomeDays = new Set(
    days
      .map((day, i) => (day.events.some((e) => e.amountMinor > 0 && e.sourceType !== "transfer") ? i : -1))
      .filter((i) => i >= 0),
  );
  const lowIndex = days.findIndex((day) => day.date === safe.minimumBalanceDate);
  const lit = new Set<number>([0, ...incomeDays, ...(lowIndex >= 0 ? [lowIndex] : [])]);

  const nextIncome = detailed.forecast.events.find(
    (event) => event.amountMinor > 0 && event.sourceType !== "transfer",
  );
  const upcoming = dueThisMonth({
    bills,
    forecast: detailed.forecast,
    labels: detailed.labels,
    today,
    currencyCode: currency,
  });

  const runningSync = syncRuns.find((run) => run.status === "running");
  const toWatch = budgets
    .filter((budget) => budget.isOver || budget.isNearLimit)
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, 3);

  return (
    <>
      {header}
      <ScreenBody className="lg:grid lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          <Panel className="row-in gap-2.5" aria-label="Safe to spend" style={{ "--i": 0 } as React.CSSProperties}>
            <PanelLabel>Safe to spend · rest of {monthName}</PanelLabel>
            <BigNumber size="display">{money(safe.safeToSpendMinor)}</BigNumber>
            <p className="text-base text-ink-2">
              {nextIncome
                ? `${eventLabel(detailed.labels.get(nextIncome.logicalKey), nextIncome.sourceType)} expected ${formatWeekdayDay(nextIncome.expectedAt)}.`
                : `No income expected before ${monthName} ends.`}
              {safe.bestOption.cardId ? ` Most room on ${safe.bestOption.label}.` : ""}
            </p>
            <Marks
              className="pt-2"
              values={days.map((day) => day.closingBalanceMinor)}
              lit={lit}
              label={`Projected balance for the next ${days.length} days. Lowest ${money(safe.minimumBalanceMinor)} on ${formatDayMonth(safe.minimumBalanceDate)}.`}
              startLabel="Today"
              endLabel={days.length > 0 ? formatDayMonth(days[days.length - 1]!.date) : undefined}
            />
            <Rule />
            <KeyValue
              label="Lowest balance"
              value={`${money(safe.minimumBalanceMinor)} · ${formatDayMonth(safe.minimumBalanceDate)}`}
            />
            {safe.staleAccountNames.length > 0 && (
              <p className="text-[13px] font-medium text-ink-3">
                Not synced recently: {safe.staleAccountNames.join(", ")}.
              </p>
            )}
          </Panel>

          {runningSync && (
            <Panel className="gap-1.5" aria-live="polite">
              <div className="flex items-center justify-between gap-3">
                <p className="text-base font-semibold text-ink">Bank sync running</p>
                <span aria-hidden className="flex gap-1.5">
                  <span className="size-1.5 rounded-full bg-ink" />
                  <span className="size-1.5 rounded-full bg-ink-2" />
                  <span className="size-1.5 rounded-full bg-dim" />
                </span>
              </div>
              <p className="text-[13px] font-medium text-ink-3">
                {runningSync.institution ?? "Your bank"} updating. Numbers refresh when it finishes.
              </p>
            </Panel>
          )}

          <div className="hidden gap-4 lg:grid lg:grid-cols-2">
            <Panel>
              <PanelLabel>Net worth</PanelLabel>
              <BigNumber size="title">{money(netWorth.netWorthMinor)}</BigNumber>
              <p className="text-[13px] font-medium text-ink-2">
                {money(netWorth.assetsMinor)} held · {money(netWorth.liabilitiesMinor)} owed
              </p>
            </Panel>
            <Panel>
              <PanelLabel>Spent in {monthName}</PanelLabel>
              <BigNumber size="title">{money(month.expenseMinor)}</BigNumber>
              <p className="text-[13px] font-medium text-ink-2">{money(month.incomeMinor)} came in</p>
            </Panel>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          <Panel className="row-in" aria-label={`Still due in ${monthName}`} style={{ "--i": 1 } as React.CSSProperties}>
            <PanelLabel aside="Commitments" href="/plan/commitments">
              Still due in {monthName}
            </PanelLabel>
            {upcoming.length === 0 ? (
              <p className="text-base text-ink-2">Nothing else due this month.</p>
            ) : (
              <DueList rows={upcoming} today={today} money={(minor) => money(minor)} />
            )}
          </Panel>

          {toWatch.length > 0 && (
            <Panel className="hidden lg:flex">
              <PanelLabel aside="Budgets" href="/plan/budgets">
                Budgets to watch
              </PanelLabel>
              <List>
                {toWatch.map((budget) => (
                  <ListItem key={budget.id}>
                    <BudgetRow budget={budget} money={(minor) => money(minor)} />
                  </ListItem>
                ))}
              </List>
            </Panel>
          )}
        </div>
      </ScreenBody>
    </>
  );
}
