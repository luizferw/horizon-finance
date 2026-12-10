"use client";

import * as React from "react";
import { BigNumber, ChipLink, Panel, PanelLabel } from "@/components/horizon/kit";
import { FlowAmount } from "@/components/horizon/flow-amount";
import { formatMoney } from "@/lib/format";

export interface MonthSummary {
  /** `YYYY-MM`, matching the `data-commitments-month` of its section. */
  month: string;
  monthName: string;
  isThisMonth: boolean;
  totalMinor: number;
  budgetsMinor: number;
  receivableMinor: number;
  toPay: number;
}

/** A section counts as "the month you are reading" once its top passes this line. */
const READING_LINE_PX = 160;

/**
 * The totals beside the stacked months. On a desktop it stays in view while
 * the list scrolls and follows the month whose section is under the reading
 * line; the figures themselves are the server's, one set per month.
 */
export function MonthSummaryPanel({
  summaries,
  withBudgets,
  budgetsHref,
  currency,
  locale,
}: {
  summaries: MonthSummary[];
  withBudgets: boolean;
  budgetsHref: string;
  currency: string;
  locale: string;
}) {
  const [active, setActive] = React.useState<string | undefined>(summaries[0]?.month);

  React.useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-commitments-month]"));
    if (sections.length === 0) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = sections[0]!.dataset.commitmentsMonth;
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= READING_LINE_PX) current = section.dataset.commitmentsMonth;
      }
      // At the very bottom the last month may never reach the line; it is the one being read.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        current = sections[sections.length - 1]!.dataset.commitmentsMonth;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const summary = summaries.find((s) => s.month === active) ?? summaries[0];
  if (!summary) return null;
  const amount = (signedMinor: number) => (
    <FlowAmount signedMinor={signedMinor} currencyCode={currency} locale={locale} />
  );

  return (
    <Panel className="gap-2.5" aria-live="polite">
      <PanelLabel>
        {withBudgets ? "Committed and budgeted" : "Committed"} in {summary.monthName}
        {summary.isThisMonth ? " · still to pay" : ""}
      </PanelLabel>
      <BigNumber>
        {formatMoney(summary.totalMinor, currency, { locale })}
      </BigNumber>
      <p className="text-base text-ink-2">
        {summary.toPay} {summary.toPay === 1 ? "commitment" : "commitments"} to pay
      </p>
      <div className="flex">
        <ChipLink href={budgetsHref} selected={withBudgets} replace>
          Include budgets
        </ChipLink>
      </div>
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
