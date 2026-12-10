import type { Metadata } from "next";
import { todayIso } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { listBills } from "@/modules/bills/queries";
import { DueList } from "@/components/plan/due-list";
import { dueThisMonth } from "../plan-data";
import { formatMoney } from "@/lib/format";
import { getUserSettings } from "@/modules/settings/queries";
import {
  buildUserForecastDetailed,
  getConfidenceBreakdown,
  getFinancePosition,
  getMonthlyOutlook,
} from "@/modules/finance/queries";
import {
  getFutureView,
  type FutureView,
} from "@/modules/future/queries";
import { Freshness } from "@/components/plan/financial-position";
import { BigNumber, Panel, PanelLabel } from "@/components/horizon/kit";
import { List, ListItem } from "@/components/horizon/list";
import { GoalRow } from "@/components/plan/sections";
import { MonthlyOutlook } from "@/components/plan/monthly-outlook";
import { ConfidenceBreakdownMeter } from "@/components/plan/confidence-breakdown";
import { ForecastHorizonChart, type HorizonSeries } from "@/components/plan/forecast-horizon-chart";

export const metadata: Metadata = { title: "Forecast" };

/** The horizons the forecast chart lets you switch between. */
const CHART_HORIZONS: Array<{ days: number; label: string }> = [
  { days: 30, label: "30d" },
  { days: 60, label: "60d" },
  { days: 90, label: "90d" },
  { days: 180, label: "6m" },
  { days: 365, label: "12m" },
];

export default async function FuturePage() {
  const user = await requireUser();
  const [settings, future, position, monthlyOutlook, confidence, horizonForecasts, bills] =
    await Promise.all([
      getUserSettings(user.id),
      getFutureView(user.id),
      getFinancePosition(user.id),
      // This month plus the next three, which is the window a bill or a card
      // statement actually lands in.
      getMonthlyOutlook(user.id, 4),
      getConfidenceBreakdown(user.id, 90),
      Promise.all(CHART_HORIZONS.map((h) => buildUserForecastDetailed(user.id, h.days))),
      listBills(user.id),
    ]);
  const currency = settings.currencyCode;
  const today = todayIso();
  // The 30-day run always reaches the end of this month, so "coming up" reads
  // the same run the chart draws rather than a third one.
  const due = dueThisMonth({
    bills,
    forecast: horizonForecasts[0]!.forecast,
    labels: horizonForecasts[0]!.labels,
    today,
    currencyCode: currency,
  });

  // Each horizon is its own engine run — the chart only ever switches
  // between fully precomputed series, never recomputes one client-side.
  const chartSeries: HorizonSeries[] = horizonForecasts.map(({ forecast, labels }, i) => ({
    horizonDays: CHART_HORIZONS[i]!.days,
    label: CHART_HORIZONS[i]!.label,
    data: forecast.days.map((day) => ({
      date: day.date,
      closingBalanceMinor: day.closingBalanceMinor,
      // The engine's own events for the day, so the tooltip can say what moved
      // the balance without the client deriving anything.
      movements: day.events.map((event) => ({
        id: event.id,
        label: labels.get(event.logicalKey) ?? event.sourceType,
        amountMinor: event.amountMinor,
      })),
    })),
    openingBalanceMinor: forecast.openingBalanceMinor,
    minimumBalanceMinor: forecast.minimumBalanceMinor,
    minimumBalanceDate: forecast.minimumBalanceDate,
  }));

  const money = (minor: number, code: string) => formatMoney(minor, code, { locale: settings.locale });

  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-4">
        <Panel className="row-in" aria-label="Your financial position" style={{ "--i": 0 } as React.CSSProperties}>
          <PanelLabel>Net balance now</PanelLabel>
          <BigNumber>{money(position.balanceMinor, currency)}</BigNumber>
          <Freshness position={position} />
        </Panel>
        <Panel className="row-in" aria-label="Committed each month" style={{ "--i": 1 } as React.CSSProperties}>
          <PanelLabel aside="Commitments" href="/plan/commitments">
            Committed each month
          </PanelLabel>
          <Committed future={future} money={(minor) => money(minor, currency)} />
        </Panel>
      </div>

      <Panel className="row-in" aria-label="Projected balance by month" style={{ "--i": 2 } as React.CSSProperties}>
        <PanelLabel>Projected net balance</PanelLabel>
        <MonthlyOutlook months={monthlyOutlook} currency={currency} locale={settings.locale} />
      </Panel>

      <Panel className="row-in gap-5" aria-label="Balance forecast" style={{ "--i": 3 } as React.CSSProperties}>
        <ForecastHorizonChart series={chartSeries} currency={currency} />
        <div className="flex flex-col gap-2">
          <PanelLabel>Confidence in this forecast</PanelLabel>
          <ConfidenceBreakdownMeter breakdown={confidence} />
        </div>
      </Panel>

      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
        <Panel aria-label="Due this month">
          <PanelLabel aside="Commitments" href="/plan/commitments">
            Due this month
          </PanelLabel>
          {due.length > 0 ? (
            <DueList rows={due} today={today} locale={settings.locale} />
          ) : (
            <p className="text-base text-ink-2">Nothing else due this month.</p>
          )}
        </Panel>
        <Panel aria-label="Your goals">
          <PanelLabel
            aside={future.goalsActive > 0 ? `${money(future.goalsRemainingMinor, currency)} to save` : "Goals"}
            href="/plan/goals"
          >
            Your goals
          </PanelLabel>
          {future.goals.length > 0 ? (
            <List>
              {future.goals.map((goal) => (
                <ListItem key={goal.id}>
                  <GoalRow goal={goal} money={money} />
                </ListItem>
              ))}
            </List>
          ) : (
            <p className="text-base text-ink-2">Name something you&apos;re saving toward to see its path here.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

/* ───────────────────────────── Committed ────────────────────────────── */

/**
 * What every month is already spoken for: bills to pay (and recurring
 * spending, if any is left), with what bills to receive bring in under it.
 */
function Committed({
  future,
  money,
}: {
  future: FutureView;
  money: (minor: number) => string;
}) {
  if (future.committedMonthlyMinor === 0 && future.billsIncomeMonthlyMinor === 0) {
    return <p className="text-base text-ink-2">No bills set up yet.</p>;
  }
  return (
    <>
      <BigNumber>{money(future.committedMonthlyMinor)}</BigNumber>
      <p className="text-base text-ink-2">
        {future.committedCount} {future.committedCount === 1 ? "bill" : "bills"} to pay
        {future.billsIncomeMonthlyMinor > 0
          ? ` · ${money(future.billsIncomeMonthlyMinor)} to receive`
          : ""}
      </p>
    </>
  );
}
