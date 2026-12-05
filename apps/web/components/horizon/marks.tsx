import { cn } from "@/lib/utils";

/**
 * The signature of the system: thin rounded marks, one per day.
 *
 * Each mark's height is the day's projected (or recorded) balance as the
 * engine reported it, scaled only to fit the box — the lowest day keeps a
 * visible stub, the highest reaches the top. Lit marks (ink) are the days the
 * caller wants seen: today, payday, the low point. Everything else is the empty
 * track colour. Nothing is summed or derived here; it only draws.
 */
export function Marks({
  values,
  lit,
  label,
  startLabel,
  endLabel,
  dimmed = false,
  size = "hero",
  className,
}: {
  values: number[];
  /** Indexes drawn in ink. */
  lit: ReadonlySet<number>;
  /** What the marks say, for a screen reader. */
  label: string;
  startLabel?: string;
  endLabel?: string;
  /** Offline: lit marks drop to ink-2. */
  dimmed?: boolean;
  size?: "hero" | "small";
  className?: string;
}) {
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const heightOf = (value: number) => (span === 0 ? 0.5 : 0.15 + ((value - min) / span) * 0.85);

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      <div
        role="img"
        aria-label={label}
        className={cn(
          "flex w-full items-end justify-between pt-2 lg:pt-3",
          size === "hero" ? "h-[114px] lg:h-[212px]" : "h-[78px] lg:h-[110px]",
        )}
      >
        {values.map((value, i) => (
          <span
            key={i}
            className={cn(
              "grow-y block w-1.5 rounded-[4px]",
              size === "hero" && "lg:w-2.5 lg:rounded-[5px]",
              lit.has(i) ? (dimmed ? "bg-ink-2" : "bg-ink") : "bg-soft",
            )}
            style={{ height: `${heightOf(value) * 100}%`, "--i": i } as React.CSSProperties}
          />
        ))}
      </div>
      {(startLabel || endLabel) && (
        <div className="flex items-center justify-between gap-3 text-xs font-medium text-ink-3">
          <span>{startLabel}</span>
          <span>{endLabel}</span>
        </div>
      )}
    </div>
  );
}
