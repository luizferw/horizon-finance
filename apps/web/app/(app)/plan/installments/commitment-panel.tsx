import type { InstallmentCommitment } from "@horizon/planning";
import { formatMoney, formatMonth } from "@/lib/format";
import { Panel, PanelLabel } from "@/components/horizon/kit";
import { cn } from "@/lib/utils";

/** 2_345 bps → "23.5%". Formatting only: the engine computed the share. */
function shareText(shareBps: number | null): string {
  if (shareBps === null) return "—";
  return `${(shareBps / 100).toFixed(shareBps % 100 === 0 ? 0 : 1)}%`;
}

const BASIS_NOTE: Record<InstallmentCommitment["incomeBasis"], string> = {
  projected: "Share of the income your forecast projects for each month.",
  history: "No income is projected, so each month is read against your average monthly income of the last months.",
  none: "No income is projected or recorded, so there is no share of income.",
};

/**
 * What the instalments already take from each of the next twelve months, and
 * when that lets go. Every figure is `installmentCommitment`'s; the bars are
 * drawn against the heaviest month, which is layout, not arithmetic on money.
 */
export function CommitmentPanel({
  commitment,
  locale,
}: {
  commitment: InstallmentCommitment & { currencyCode: string };
  locale: string;
}) {
  const money = (minor: number) => formatMoney(minor, commitment.currencyCode, { locale });
  const heaviest = Math.max(...commitment.months.map((m) => m.totalMinor), 1);
  const { drop } = commitment;

  return (
    <Panel className="gap-4">
      <PanelLabel>Committed, next 12 months</PanelLabel>
      {drop ? (
        <p className="text-base text-ink">
          Falls most in <span className="font-semibold">{formatMonth(drop.month, locale)}</span>: {money(drop.fromMinor)} →{" "}
          {money(drop.toMinor)} a month
          {drop.endingPlans.length > 0 && (
            <>
              , as {drop.endingPlans.slice(0, 3).map((p) => p.label).join(", ")}
              {drop.endingPlans.length > 3 ? ` and ${drop.endingPlans.length - 3} more` : ""} end
            </>
          )}
          .
        </p>
      ) : (
        <p className="text-base text-ink">The commitment does not fall in the next 12 months.</p>
      )}
      <ul className="flex flex-col gap-2">
        {commitment.months.map((month) => (
          <li key={month.month} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto_3.5rem] items-center gap-3 text-[13px]">
            <span className="font-medium text-ink-2">{formatMonth(month.month, locale)}</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-raised">
              <span
                className={cn("block h-full rounded-full bg-ink", drop?.month === month.month && "bg-success")}
                style={{ width: `${(month.totalMinor / heaviest) * 100}%` }}
              />
            </span>
            <span className="font-amount tabular-nums text-ink">{month.totalMinor > 0 ? money(month.totalMinor) : "—"}</span>
            <span className="text-right font-amount tabular-nums text-ink-3">{shareText(month.shareBps)}</span>
          </li>
        ))}
      </ul>
      <p className="text-[13px] font-medium text-ink-3">
        {BASIS_NOTE[commitment.incomeBasis]}
        {commitment.beyondWindowMinor > 0 && ` ${money(commitment.beyondWindowMinor)} more runs past these months.`}
      </p>
    </Panel>
  );
}
