import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The one way an amount that moves money is shown: + in green for money in,
 * − in red for money out. `signedMinor` carries the direction (positive in,
 * negative out); zero is neither. Balances and totals are not flows and keep
 * plain ink — use `formatMoney` for those.
 */
export function flowText(signedMinor: number, currencyCode: string, locale?: string): string {
  return formatMoney(signedMinor, currencyCode, { locale, signDisplay: "exceptZero" });
}

export function flowClass(signedMinor: number): string | undefined {
  if (signedMinor > 0) return "text-money-in";
  if (signedMinor < 0) return "text-money-out";
  return undefined;
}

export function FlowAmount({
  signedMinor,
  currencyCode,
  locale,
  className,
}: {
  signedMinor: number;
  currencyCode: string;
  locale?: string;
  className?: string;
}) {
  return (
    <span className={cn("whitespace-nowrap tnum", flowClass(signedMinor), className)}>
      {flowText(signedMinor, currencyCode, locale)}
    </span>
  );
}
