"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { checkAffordability, saveAffordAsPlan, type AffordResult } from "@/modules/finance/afford-actions";
import { formatDayMonth, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useIsDesktop } from "@/hooks/use-desktop";
import { ChipRow, chipClass, quietPillClass } from "@/components/horizon/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

const COUNTS = [1, 3, 6, 10, 12] as const;

const REJECTION_TEXT: Record<string, string> = {
  NEGATIVE_BALANCE: "balance goes below zero",
  HARD_RESERVE_VIOLATED: "it dips into your hard reserve",
  CREDIT_LIMIT_EXCEEDED: "it doesn't fit the card limit",
  DEADLINE_EXCEEDED: "it finishes after the deadline",
};

/**
 * "Can I afford?" (frames 10 and 11): price, name, how to pay and which
 * instalment counts to compare; the engine's comparator answers. A bottom
 * sheet on a phone, a side panel on desktop. Opens from the header pill or
 * from `?afford=1`, which is how Today links here.
 */
export function AffordSheet({
  cards,
  currency,
  locale,
}: {
  cards: Array<{ id: string; name: string }>;
  currency: string;
  locale: string;
}) {
  const desktop = useIsDesktop();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = React.useState(searchParams.get("afford") === "1");
  const [price, setPrice] = React.useState("");
  const [name, setName] = React.useState("");
  const [cardId, setCardId] = React.useState<string | null>(cards[0]?.id ?? null);
  const [counts, setCounts] = React.useState<number[]>(cards.length > 0 ? [1, 3, 10] : [1]);
  const [result, setResult] = React.useState<AffordResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, startTransition] = React.useTransition();
  const priceRef = React.useRef<HTMLInputElement>(null);

  const money = (minor: number) => formatMoney(minor, currency, { locale });

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next && searchParams.get("afford")) router.replace(pathname, { scroll: false });
    if (!next) setResult(null);
  }

  // Typed in the user's locale: "2.400,50" and "2400.50" both mean the same price.
  function parsedPrice(): number | null {
    const clean = price.replace(/[^\d.,]/g, "");
    if (!clean) return null;
    const decimalComma = locale.startsWith("pt") || /,\d{1,2}$/.test(clean);
    const normalised = decimalComma ? clean.replace(/\./g, "").replace(",", ".") : clean.replace(/,/g, "");
    const value = Number(normalised);
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function check(event: React.FormEvent) {
    event.preventDefault();
    const amount = parsedPrice();
    if (amount === null) {
      setError("Enter a price.");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        setResult(await checkAffordability({ name, amount, cardId, counts }));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn’t check that right now.");
      }
    });
  }

  function save(installments: number) {
    const amount = parsedPrice();
    if (amount === null) return;
    startTransition(async () => {
      try {
        const { planId } = await saveAffordAsPlan({
          name: name.trim() || "Purchase",
          amount,
          cardId,
          installments,
        });
        toast.success("Saved as a purchase plan");
        onOpenChange(false);
        router.push(`/plan/purchases/${planId}`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn’t save the plan");
      }
    });
  }

  const pick = result?.recommendedOptionId ?? result?.leastBadOptionId;
  const picked = result?.options.find((o) => o.id === pick);
  const optionTitle = (o: AffordResult["options"][number]) =>
    o.method === "pix"
      ? "1× Pix today"
      : `${o.installments}× ${money(o.firstSettlementMinor)}${o.cardName ? ` · ${o.cardName}` : ""}`;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <button type="button" onClick={() => setOpen(true)} className={quietPillClass}>
        Can I afford?
      </button>
      <SheetContent
        side={desktop ? "right" : "bottom"}
        showCloseButton={false}
        // The price is the first thing asked: focus it rather than the Cancel link.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          priceRef.current?.focus();
        }}
        className={cn("overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+24px)]", desktop ? "w-[440px] sm:max-w-[440px] pt-6" : "pt-2")}
      >
        {!result ? (
          <form onSubmit={check} className="flex flex-col gap-[22px]">
            <div className="flex min-h-12 items-center justify-between gap-3">
              <button type="button" onClick={() => onOpenChange(false)} className="min-h-12 rounded-full text-base font-medium text-ink-2 hover:text-ink">
                Cancel
              </button>
              <SheetTitle className="text-base font-semibold tracking-normal">Can I afford?</SheetTitle>
            </div>
            <SheetDescription className="sr-only">
              Compare paying now with paying in instalments, against your forecast.
            </SheetDescription>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="afford-price" className="text-[13px] font-medium text-ink-3">
                Price
              </label>
              <input
                id="afford-price"
                ref={priceRef}
                inputMode="decimal"
                autoComplete="off"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder={money(0)}
                aria-invalid={!!error}
                className="w-full bg-transparent text-[clamp(3rem,15vw,4rem)] leading-none font-semibold tracking-[-3px] text-ink tnum outline-none placeholder:text-dim"
              />
            </div>
            <Input aria-label="What is it?" placeholder="What is it?" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />

            <div className="flex flex-col gap-2.5">
              <p className="text-[13px] font-medium text-ink-3">Pay with</p>
              <ChipRow label="Pay with" className="-mx-5 px-5 pb-0 lg:mx-0 lg:flex-wrap lg:px-0">
                {cards.map((card) => (
                  <button key={card.id} type="button" aria-pressed={cardId === card.id} className={chipClass(cardId === card.id)} onClick={() => setCardId(card.id)}>
                    {card.name}
                  </button>
                ))}
                <button type="button" aria-pressed={cardId === null} className={chipClass(cardId === null)} onClick={() => setCardId(null)}>
                  Pix
                </button>
              </ChipRow>
            </div>

            {cardId && (
              <div className="flex flex-col gap-2.5">
                <p className="text-[13px] font-medium text-ink-3">Compare</p>
                <ChipRow label="Instalments to compare" className="-mx-5 px-5 pb-0 lg:mx-0 lg:px-0">
                  {COUNTS.map((count) => {
                    const on = counts.includes(count);
                    return (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={on}
                        className={chipClass(on)}
                        onClick={() =>
                          setCounts((prev) =>
                            on ? (prev.length > 1 ? prev.filter((c) => c !== count) : prev) : [...prev, count],
                          )
                        }
                      >
                        {count}×
                      </button>
                    );
                  })}
                </ChipRow>
              </div>
            )}

            {error && (
              <p role="alert" className="text-[13px] font-medium text-destructive">
                {error}
              </p>
            )}

            <Button type="submit" size="lg" className="mt-4 w-full" disabled={busy}>
              {busy ? "Checking…" : "Check"}
            </Button>
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex min-h-12 items-center justify-between gap-3">
              <button type="button" onClick={() => setResult(null)} className="min-h-12 rounded-full text-base font-medium text-ink-2 hover:text-ink">
                Back
              </button>
              <span className="truncate text-base font-semibold text-ink">
                {name.trim() ? `${name.trim()} · ` : ""}
                {money(result.amountMinor)}
              </span>
            </div>
            <div className="flex flex-col gap-0.5 pt-3 pb-1">
              <p className="text-[13px] font-medium text-ink-3">
                {result.status === "OK" ? "Recommended" : result.status === "NO_FEASIBLE_OPTION" ? "No option fits" : "Not enough data"}
              </p>
              <SheetTitle className="text-title">
                {result.status === "OK" && picked
                  ? picked.method === "pix"
                    ? "Yes, pay now"
                    : `Yes, in ${picked.installments}×`
                  : result.status === "NO_FEASIBLE_OPTION"
                    ? "Not right now"
                    : "Can’t tell yet"}
              </SheetTitle>
            </div>
            <SheetDescription className="text-base text-ink-2">
              {result.status === "INSUFFICIENT_DATA"
                ? result.blockers.join(" ")
                : picked
                  ? `${result.status === "OK" ? "Your lowest balance stays at" : "Even the least bad option leaves you at"} ${money(picked.minimumBalanceMinor)} on ${formatDayMonth(picked.minimumBalanceDate)}. Safe to spend afterwards: ${money(picked.safeToSpendAfterMinor)}.`
                  : ""}
            </SheetDescription>

            {result.options.length > 0 && (
              <>
                <div className="flex justify-between pt-1 text-[13px] font-medium text-ink-3">
                  <span>Option</span>
                  <span>Lowest balance</span>
                </div>
                <ul className="flex flex-col gap-2">
                  {result.options.map((o) => (
                    <li
                      key={o.id}
                      className={cn(
                        "flex flex-col gap-2 rounded-[24px] bg-raised p-[18px]",
                        o.id === pick && "outline-1 outline-ink",
                      )}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className={cn("text-base font-semibold", o.feasible ? "text-ink" : "text-ink-3")}>{optionTitle(o)}</span>
                        <span className={cn("shrink-0 text-base font-semibold tnum", o.feasible ? "text-ink" : "text-ink-3")}>
                          {money(o.minimumBalanceMinor)}
                        </span>
                      </div>
                      <p className="text-[13px] font-medium text-ink-3">
                        {o.feasible
                          ? o.firstSettlementDate
                            ? `${o.method === "pix" ? "Paid" : "First instalment due"} ${formatDayMonth(o.firstSettlementDate)}. Lowest on ${formatDayMonth(o.minimumBalanceDate)}.`
                            : `Lowest on ${formatDayMonth(o.minimumBalanceDate)}.`
                          : `Not feasible: ${o.rejections.map((r) => REJECTION_TEXT[r] ?? r).join(", ")}.`}
                      </p>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {picked && result.status === "OK" && (
              <Button variant="secondary" size="lg" className="mt-5 w-full" disabled={busy} onClick={() => save(picked.installments)}>
                Save as purchase plan
              </Button>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
