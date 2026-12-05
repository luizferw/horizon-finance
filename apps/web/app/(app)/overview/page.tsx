import type { Metadata } from "next";
import Link from "next/link";
import { addDays, todayIso } from "@kosh/domain";
import { BUDGET_ESTIMATE_SOURCE } from "@hermes-finance/forecast";
import { requireUser } from "@/lib/session";
import { formatDayMonth, formatLongDay, formatMoney, formatMonthName, formatWeekdayDay } from "@/lib/format";
import { getNetWorthSummary, listAccounts } from "@/modules/accounts/queries";
import { getMonthSummary } from "@/modules/reports/queries";
import { listBudgetsWithProgress } from "@/modules/budgets/queries";
import { buildUserForecastDetailed, getSafeToSpend } from "@/modules/finance/queries";
import { listSyncRuns } from "@/modules/open-finance/queries";
import { getUserSettings } from "@/modules/settings/queries";
import {
  Bar,
  BigNumber,
  Dot,
  EmptyState,
  ItemRow,
  KeyValue,
  Panel,
  PanelLabel,
  Rule,
  RuleList,
  ScreenBody,
  ScreenHeader,
  quietPillClass,
  roundButtonClass,
} from "@/components/horizon/kit";
import { Marks } from "@/components/horizon/marks";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Today" };

/** A card statement's engine label is "Fatura <card>"; the app speaks English. */
function eventLabel(label: string | undefined, sourceType: string): string {
  if (!label) return sourceType.replace(/_/g, " ");
  return label.startsWith("Fatura ") ? `${label.slice("Fatura ".length)} statement` : label;
}

export default async function TodayPage() {
  const user = await requireUser();
  const today = todayIso();
  const [settings, accounts, safe, detailed, netWorth, month, budgets, syncRuns] = await Promise.all([
    getUserSettings(user.id),
    listAccounts(user.id),
    // The headline and its marks come from the same engine run the MCP
    // `get_safe_to_spend` tool and the Forecast screen read (PRD R6).
    getSafeToSpend(user.id, 30),
    // Same horizon, for the event names the safe-to-spend view does not carry.
    buildUserForecastDetailed(user.id, 30),
    getNetWorthSummary(user.id),
    getMonthSummary(user.id),
    listBudgetsWithProgress(user.id),
    listSyncRuns(user.id, 5),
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
  const until = addDays(today, 14);
  const upcoming = detailed.forecast.events
    .filter(
      (event) =>
        event.expectedAt <= until &&
        event.sourceType !== BUDGET_ESTIMATE_SOURCE &&
        event.sourceType !== "transfer",
    )
    .slice(0, 8);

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
            <PanelLabel>Safe to spend · next 30 days</PanelLabel>
            <BigNumber size="display">{money(safe.safeToSpendMinor)}</BigNumber>
            <p className="text-base text-ink-2">
              {nextIncome
                ? `${eventLabel(detailed.labels.get(nextIncome.logicalKey), nextIncome.sourceType)} expected ${formatWeekdayDay(nextIncome.expectedAt)}.`
                : "No income expected in the next 30 days."}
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
              <PanelLabel>Spent in {formatMonthName(today)}</PanelLabel>
              <BigNumber size="title">{money(month.expenseMinor)}</BigNumber>
              <p className="text-[13px] font-medium text-ink-2">{money(month.incomeMinor)} came in</p>
            </Panel>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          <Panel className="row-in" aria-label="Next 14 days" style={{ "--i": 1 } as React.CSSProperties}>
            <PanelLabel>Next 14 days</PanelLabel>
            {upcoming.length === 0 ? (
              <p className="text-base text-ink-2">Nothing due and nothing expected.</p>
            ) : (
              <RuleList>
                {upcoming.map((event) => (
                  <ItemRow
                    key={event.id}
                    title={eventLabel(detailed.labels.get(event.logicalKey), event.sourceType)}
                    subtitle={`${event.amountMinor > 0 ? "Expected" : "Due"} ${formatDayMonth(event.expectedAt)}`}
                    value={money(event.amountMinor > 0 ? event.amountMinor : -event.amountMinor, event.amountMinor > 0)}
                  />
                ))}
              </RuleList>
            )}
          </Panel>

          {toWatch.length > 0 && (
            <Panel className="hidden gap-4 lg:flex">
              <PanelLabel aside="Budgets" href="/plan/budgets">
                Budgets to watch
              </PanelLabel>
              {toWatch.map((budget) => {
                const color = budget.categories[0]?.color ?? null;
                const seed = budget.categories[0]?.name ?? null;
                return (
                  <div key={budget.id} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Dot color={color} seed={seed} />
                        <span className="truncate text-base font-semibold text-ink">{budget.name}</span>
                      </span>
                      <span className="shrink-0 text-base font-semibold text-ink tnum">
                        {money(budget.spentMinor)} of {money(budget.plannedMinor)}
                      </span>
                    </div>
                    <Bar ratio={budget.ratio} color={color} seed={seed} label={`${budget.name}: ${Math.round(budget.ratio * 100)}% used`} />
                    <p className="text-[13px] font-medium text-ink-3">
                      {budget.isOver
                        ? `${money(-budget.remainingMinor)} over`
                        : `${money(budget.remainingMinor)} left`}
                    </p>
                  </div>
                );
              })}
            </Panel>
          )}
        </div>
      </ScreenBody>
    </>
  );
}
