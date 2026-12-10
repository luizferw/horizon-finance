"use client";

import { BigNumber, Panel, PanelLabel } from "@/components/horizon/kit";
import { FlowAmount } from "@/components/horizon/flow-amount";
import { formatMoney } from "@/lib/format";
import { IncludeBudgetsSwitch, useIncludeBudgets } from "./budgets-toggle";

export interface MonthSummary {
  month: string;
  monthName: string;
  isThisMonth: boolean;
  /** Bills, statements and recurring payments still to pay — never budgets. */
  committedMinor: number;
  /** Budget estimates for the month; added only while the page's switch is on. */
  budgetsMinor: number;
  receivableMinor: number;
  toPay: number;
}

/**
 * One month's totals. Each month has its own card; on a desktop the page
 * makes it sticky inside that month's row, so it stays beside the month while
 * it is read and leaves with it. Both totals come from the server; the switch
 * only picks which one shows.
 */
export function MonthSummaryCard({
  summary,
  currency,
  locale,
}: {
  summary: MonthSummary;
  currency: string;
  locale: string;
}) {
  const { on: withBudgets } = useIncludeBudgets();
  const budgetsMinor = withBudgets ? summary.budgetsMinor : 0;
  const totalMinor = summary.committedMinor + budgetsMinor;
  const amount = (signedMinor: number) => (
    <FlowAmount signedMinor={signedMinor} currencyCode={currency} locale={locale} />
  );

  return (
    <Panel className="gap-2.5">
      <PanelLabel>
        {withBudgets ? "Committed and budgeted" : "Committed"} in {summary.monthName}
        {summary.isThisMonth ? " · still to pay" : ""}
      </PanelLabel>
      <BigNumber>{formatMoney(totalMinor, currency, { locale })}</BigNumber>
      <p className="text-base text-ink-2">
        {summary.toPay} {summary.toPay === 1 ? "commitment" : "commitments"} to pay
      </p>
      <IncludeBudgetsSwitch id={`include-budgets-${summary.month}`} />
      {(summary.receivableMinor > 0 || budgetsMinor > 0) && (
        <dl className="flex flex-col gap-1.5 border-t border-border pt-3 text-[15px]">
          {budgetsMinor > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-ink-2">Budgets · estimate</dt>
              <dd className="font-amount font-semibold tabular-nums">{amount(-budgetsMinor)}</dd>
            </div>
          )}
          {summary.receivableMinor > 0 && (
            <>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-2">To receive</dt>
                <dd className="font-amount font-semibold tabular-nums">{amount(summary.receivableMinor)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-2">Net</dt>
                <dd className="font-amount font-semibold tabular-nums">
                  {amount(summary.receivableMinor - totalMinor)}
                </dd>
              </div>
            </>
          )}
        </dl>
      )}
    </Panel>
  );
}
