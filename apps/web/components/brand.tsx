import { cn } from "@/lib/utils";
import { BRAND_INITIAL, BRAND_SHORT } from "@/lib/brand";

/**
 * Horizon has no symbol — the wordmark is the logo. Instrument Serif,
 * tightened, set in ink. `BrandInitial` is the wordmark reduced to its first
 * letter for the collapsed sidebar rail. The name itself lives in lib/brand.ts.
 */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "font-serif text-[1.6rem] leading-none tracking-[-0.015em] text-foreground",
        className,
      )}
    >
      {BRAND_SHORT}
    </span>
  );
}

export function BrandInitial({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "font-serif text-2xl leading-none tracking-[-0.015em] text-foreground",
        className,
      )}
      aria-hidden
    >
      {BRAND_INITIAL}
    </span>
  );
}
