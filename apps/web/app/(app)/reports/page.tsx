import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import {
  getYearSummary,
  getMonthlyFlows,
  getNetWorthSeries,
} from "@/modules/reports/queries";
import {
  getPatternsView,
  type CategoryDrift,
} from "@/modules/patterns/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { getTagTotals, type TagTotalNamed } from "@/modules/tags/queries";
import { calendarYearRange, monthRange, todayIso } from "@horizon/domain";
import Link from "next/link";
import { ChipLink, ChipRow, KeyValue, Panel, PanelLabel, RuleList, ScreenBody, ScreenHeader } from "@/components/horizon/kit";
import { IncomeExpenseChart } from "@/components/charts/income-expense-chart";
import { NetWorthChart } from "@/components/charts/net-worth-chart";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/format";

export const metadata: Metadata = { title: "Patterns" };

const TAG_PERIODS = [
  { value: "all", label: "All time" },
  { value: "year", label: "This year" },
  { value: "month", label: "This month" },
] as const;
type TagPeriod = (typeof TAG_PERIODS)[number]["value"];

/** The window each "By tag" chip covers; the get_tag_totals tool documents the same mapping. */
function tagWindow(period: TagPeriod): { from?: string; to?: string } {
  const today = todayIso();
  if (period === "month") {
    const { start, end } = monthRange(today);
    return { from: start, to: end };
  }
  if (period === "year") {
    const { start, end } = calendarYearRange(today);
    return { from: start, to: end };
  }
  return {};
}

export default async function PatternsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const tagPeriod: TagPeriod = TAG_PERIODS.some((p) => p.value === params.tags)
    ? (params.tags as TagPeriod)
    : "all";
  const settings = await getUserSettings(user.id);
  const [patterns, flows, netWorthData, fy, tagTotals] = await Promise.all([
    getPatternsView(user.id),
    getMonthlyFlows(user.id, 8),
    getNetWorthSeries(user.id, 8),
    getYearSummary(user.id),
    getTagTotals(user.id, tagWindow(tagPeriod)),
  ]);
  const currency = settings.currencyCode;
  const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long" }).format(
    new Date(),
  );

  const rhythmRead =
    patterns.ofMonths === 0
      ? "Not enough history yet to read your rhythm."
      : patterns.keptMonths === patterns.ofMonths
        ? `You've kept money every one of the last ${patterns.ofMonths} months.`
        : `You've kept money in ${patterns.keptMonths} of the last ${patterns.ofMonths} months.`;

  const spendDelta = patterns.thisMonthSpendMinor - patterns.lastMonthSpendMinor;

  return (
    <>
      <ScreenHeader
        title="Patterns"
        back={{ href: "/transactions", label: "Activity" }}
        description={`Aggregates use ${currency}; foreign-currency activity is excluded.`}
      />

      <ScreenBody className="lg:grid lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          <Panel className="row-in" aria-label="Your rhythm" style={{ "--i": 0 } as React.CSSProperties}>
            <PanelLabel>Your rhythm · last 8 months</PanelLabel>
            <p className="text-xl font-semibold leading-snug text-ink text-balance">{rhythmRead}</p>
            <IncomeExpenseChart data={flows} currencyCode={currency} className="h-48 w-full" />
            <RuleList>
              <KeyValue
                label="Average savings rate"
                value={
                  <span className={patterns.avgSavingsRatePct >= 0 ? "text-primary" : "text-destructive"}>
                    {patterns.avgSavingsRatePct}%
                  </span>
                }
              />
              <KeyValue label="Months you kept money" value={`${patterns.keptMonths} of ${patterns.ofMonths}`} />
            </RuleList>
          </Panel>

          <Panel className="row-in" aria-label="Where it goes" style={{ "--i": 1 } as React.CSSProperties}>
            <PanelLabel>Where it goes · {monthLabel}</PanelLabel>
            <WeightBars drift={patterns.drift} currency={currency} />
          </Panel>

          <Panel className="row-in" aria-label="What's shifting" style={{ "--i": 2 } as React.CSSProperties}>
            <PanelLabel aside="vs last month">What&apos;s shifting</PanelLabel>
            <DriftList drift={patterns.drift} currency={currency} />
            {spendDelta !== 0 && (
              <p className="border-t border-border pt-3 text-[13px] font-medium text-ink-3">
                Overall you spent{" "}
                <span className="font-amount tabular-nums text-ink">{formatMoney(Math.abs(spendDelta), currency)}</span>{" "}
                {spendDelta > 0 ? "more" : "less"} than last month.
              </p>
            )}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          <Panel className="row-in" aria-label="Net worth" style={{ "--i": 3 } as React.CSSProperties}>
            <PanelLabel>Net worth · last 8 months</PanelLabel>
            <NetWorthChart data={netWorthData} currencyCode={currency} className="h-56 w-full" />
          </Panel>

          <Panel className="row-in" aria-label={fy.label} style={{ "--i": 4 } as React.CSSProperties}>
            <PanelLabel>{fy.label}</PanelLabel>
            <RuleList>
              <KeyValue label="Earned" value={formatMoney(fy.incomeMinor, currency)} />
              <KeyValue label="Spent" value={formatMoney(fy.expenseMinor, currency)} />
              <KeyValue
                label={`Saved · ${fy.savingsRatePct}% of income`}
                value={
                  <span className={fy.netMinor >= 0 ? "text-primary" : "text-destructive"}>
                    {formatMoney(fy.netMinor, currency, { signDisplay: "exceptZero" })}
                  </span>
                }
              />
            </RuleList>
          </Panel>

          <Panel className="row-in" aria-label="By tag" style={{ "--i": 5 } as React.CSSProperties}>
            <PanelLabel>By tag</PanelLabel>
            <ChipRow label="Period" className="px-0 pb-0">
              {TAG_PERIODS.map((p) => (
                <ChipLink key={p.value} href={p.value === "all" ? "/reports" : `/reports?tags=${p.value}`} selected={tagPeriod === p.value} replace>
                  {p.label}
                </ChipLink>
              ))}
            </ChipRow>
            <TagTotalsList totals={tagTotals.totals} currency={tagTotals.currencyCode} />
            <p className="text-[13px] font-medium text-ink-3">
              Spending and income of transactions with each tag; transfers between your accounts are left out. A
              transaction with two tags counts in both.
            </p>
          </Panel>
        </div>
      </ScreenBody>
    </>
  );
}

/* ─────────────────────────────── Pieces ─────────────────────────────── */

/**
 * Spending this month ranked by weight against the largest category — the eye
 * reads the hierarchy of outflows before parsing a number.
 */
function WeightBars({
  drift,
  currency,
}: {
  drift: CategoryDrift[];
  currency: string;
}) {
  const spent = drift
    .filter((d) => d.currentMinor > 0)
    .sort((a, b) => b.currentMinor - a.currentMinor)
    .slice(0, 7);
  if (spent.length === 0) {
    return (
      <p className="text-base text-ink-2">
        No spending recorded this month yet.
      </p>
    );
  }
  const total = spent.reduce((s, d) => s + d.currentMinor, 0);
  const max = spent[0]!.currentMinor;

  return (
    <ul className="space-y-3.5">
      {spent.map((slice, i) => {
        const widthPct = max > 0 ? (slice.currentMinor / max) * 100 : 0;
        const sharePct = total > 0 ? Math.round((slice.currentMinor / total) * 100) : 0;
        const color = slice.color ?? "var(--chart-1)";
        return (
          <li key={slice.key} style={{ "--i": i } as React.CSSProperties}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-[3px]"
                  style={{ background: color }}
                />
                <span className="truncate">{slice.name}</span>
              </span>
              <span className="flex shrink-0 items-baseline gap-2">
                <span className="font-amount tabular-nums">
                  {formatMoney(slice.currentMinor, currency)}
                </span>
                <span className="w-8 text-right font-amount text-xs text-ink-3 tabular-nums">
                  {sharePct}%
                </span>
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-foreground/[0.05]">
              <span
                className="grow-x block h-full rounded-full"
                style={
                  { width: `${widthPct}%`, background: color, "--i": i } as React.CSSProperties
                }
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The behavioural read: which categories moved most against last month. Up is
 * carried by a clay ▲ and "more"; down by a fern ▼ and "less" — direction is
 * never on colour alone.
 */
function DriftList({
  drift,
  currency,
}: {
  drift: CategoryDrift[];
  currency: string;
}) {
  const movers = drift.filter((d) => Math.abs(d.deltaMinor) > 0).slice(0, 6);
  if (movers.length === 0) {
    return (
      <p className="text-base text-ink-2">
        Spending held steady against last month.
      </p>
    );
  }
  return (
    <ul>
      {movers.map((d, i) => {
        const up = d.deltaMinor > 0;
        return (
          <li
            key={d.key}
            className="flex items-center gap-3 border-b border-border/50 py-2.5 last:border-0"
            style={{ "--i": i } as React.CSSProperties}
          >
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-[3px]"
              style={{ background: d.color ?? "var(--chart-1)" }}
            />
            <span className="min-w-0 flex-1 truncate text-sm">{d.name}</span>
            <span
              className={cn(
                "flex items-baseline gap-1.5 text-sm",
                up ? "text-destructive" : "text-primary",
              )}
            >
              <span aria-hidden className="font-amount leading-none">
                {up ? "▲" : "▼"}
              </span>
              <span className="font-amount tabular-nums">
                {formatMoney(Math.abs(d.deltaMinor), currency)}
              </span>
              <span className="w-9 text-right text-xs text-ink-3">
                {d.isNew ? "new" : up ? "more" : "less"}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Money out and in per tag, each linking to its transactions on Activity. */
function TagTotalsList({ totals, currency }: { totals: TagTotalNamed[]; currency: string }) {
  if (totals.length === 0) {
    return (
      <p className="text-base text-ink-2">
        No tagged spending or income in this period. Tag transactions on Activity to see them here.
      </p>
    );
  }
  return (
    <ul>
      <li className="flex items-center gap-3 pb-1 text-xs text-ink-3" aria-hidden>
        <span className="flex-1" />
        <span className="w-28 text-right">Spent</span>
        <span className="w-28 text-right">Received</span>
      </li>
      {totals.map((t) => (
        <li key={t.tagId} className="flex items-center gap-3 border-b border-border/50 py-2.5 last:border-0">
          <span aria-hidden className="size-2 shrink-0 rounded-[3px]" style={{ background: t.color ?? "var(--chart-1)" }} />
          <Link href={`/transactions?tagId=${t.tagId}`} className="min-w-0 flex-1 truncate text-sm hover:underline">
            #{t.name}
            <span className="ml-2 text-xs text-ink-3">{t.count}</span>
          </Link>
          <span className="w-28 text-right font-amount text-sm tabular-nums">
            {t.expenseMinor > 0 ? formatMoney(t.expenseMinor, currency) : "—"}
          </span>
          <span className="w-28 text-right font-amount text-sm tabular-nums text-primary">
            {t.incomeMinor > 0 ? formatMoney(t.incomeMinor, currency) : "—"}
          </span>
        </li>
      ))}
    </ul>
  );
}
