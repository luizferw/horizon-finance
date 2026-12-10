import type { Metadata } from "next";
import { addDays, monthRange, todayIso } from "@horizon/domain";
import { BUDGET_ESTIMATE_SOURCE } from "@horizon/forecast";
import { requireUser } from "@/lib/session";
import { formatDayHeading, formatMoney, formatMonthName, formatMonthYear } from "@/lib/format";
import { buildUserForecastDetailed } from "@/modules/finance/queries";
import { listBills } from "@/modules/bills/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { BigNumber, ChipLink, ChipRow, EmptyState, Panel, PanelLabel } from "@/components/horizon/kit";
import { DueList } from "@/components/plan/due-list";
import { dueThisMonth, eventLabel, type DueRow } from "../plan-data";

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
 * total committed and what is expected to come in.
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
  const committedMinor = rows.reduce((total, row) => total + row.amountMinor, 0);

  const { start, end } = monthRange(`${month}-01`);
  const incoming = detailed.forecast.events.filter(
    (event) =>
      event.amountMinor > 0 &&
      event.expectedAt >= start &&
      event.expectedAt <= end &&
      event.sourceType !== "transfer" &&
      event.sourceType !== BUDGET_ESTIMATE_SOURCE,
  );
  const incomingMinor = incoming.reduce((total, event) => total + event.amountMinor, 0);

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
          <ChipLink key={value} href={`/plan/commitments?month=${value}`} selected={value === month} replace>
            {value === thisMonth ? formatMonthName(`${value}-01`) : formatMonthYear(`${value}-01`)}
          </ChipLink>
        ))}
      </ChipRow>

      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-4">
        <div className="min-w-0 lg:order-2">
          <Panel className="gap-2.5">
            <PanelLabel>
              Committed in {formatMonthName(`${month}-01`)}
              {month === thisMonth ? " · still to pay" : ""}
            </PanelLabel>
            <BigNumber>{money(committedMinor)}</BigNumber>
            <p className="text-base text-ink-2">
              {rows.length} {rows.length === 1 ? "commitment" : "commitments"}
              {incomingMinor > 0 ? ` · ${money(incomingMinor)} expected in` : ""}
            </p>
            {incoming.length > 0 && (
              <p className="text-[13px] font-medium text-ink-3">
                In:{" "}
                {incoming
                  .map((event) => eventLabel(detailed.labels.get(event.logicalKey), event.sourceType))
                  .join(", ")}
              </p>
            )}
          </Panel>
        </div>

        <div className="min-w-0 lg:order-1">
          {rows.length === 0 ? (
            <EmptyState title="Nothing committed">
              No bill, statement or recurring payment is expected in {formatMonthName(`${month}-01`)}.
            </EmptyState>
          ) : (
            <div className="flex flex-col gap-[22px] rounded-[24px] bg-card p-[18px] lg:gap-4 lg:p-3">
              {[...groups].map(([day, dayRows]) => (
                <section key={day} className="flex flex-col gap-1">
                  <h2 className="pb-1 text-[13px] font-medium text-ink-3 lg:px-3">
                    {day === "late" ? "Late" : formatDayHeading(day, today, yesterday)}
                  </h2>
                  <div className="lg:px-3">
                    <DueList rows={dayRows} today={today} money={money} />
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
