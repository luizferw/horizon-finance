import { BigNumber, Panel, PanelLabel } from "@/components/horizon/kit";
import { FlowAmount } from "@/components/horizon/flow-amount";
import { formatMoney } from "@/lib/format";

export interface MonthSummary {
  month: string;
  monthName: string;
  isThisMonth: boolean;
  totalMinor: number;
  budgetsMinor: number;
  receivableMinor: number;
  toPay: number;
}

/**
 * One month's totals. Each month has its own card; on a desktop the page
 * makes it sticky inside that month's row, so it stays beside the month while
 * it is read and leaves with it.
 */
export function MonthSummaryCard({
  summary,
  withBudgets,
  currency,
  locale,
}: {
  summary: MonthSummary;
  withBudgets: boolean;
  currency: string;
  locale: string;
}) {
  const amount = (signedMinor: number) => (
    <FlowAmount signedMinor={signedMinor} currencyCode={currency} locale={locale} />
  );

  return (
    <Panel className="gap-2.5">
      <PanelLabel>
        {withBudgets ? "Committed and budgeted" : "Committed"} in {summary.monthName}
        {summary.isThisMonth ? " · still to pay" : ""}
      </PanelLabel>
      <BigNumber>{formatMoney(summary.totalMinor, currency, { locale })}</BigNumber>
      <p className="text-base text-ink-2">
        {summary.toPay} {summary.toPay === 1 ? "commitment" : "commitments"} to pay
      </p>
      {(summary.receivableMinor > 0 || summary.budgetsMinor > 0) && (
        <dl className="mt-1 flex flex-col gap-1.5 border-t border-border pt-3 text-[15px]">
          {summary.budgetsMinor > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-ink-2">Budgets · estimate</dt>
              <dd className="font-amount font-semibold tabular-nums">{amount(-summary.budgetsMinor)}</dd>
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
                  {amount(summary.receivableMinor - summary.totalMinor)}
                </dd>
              </div>
            </>
          )}
        </dl>
      )}
    </Panel>
  );
}
