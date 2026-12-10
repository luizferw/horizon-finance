"use client";

import { usePathname } from "next/navigation";
import { ChipLink, ChipRow, ScreenHeader } from "@/components/horizon/kit";
import { SECTION_GROUPS } from "@/components/app-shell/nav";

/**
 * The header of every screen under `/plan`. Screens that belong to a tab's
 * group (Commitments: By month, Bills, Installments, Budgets; Future:
 * Forecast, Goals & reserves, Purchases) share the tab's title and its chip
 * row. Detail screens (a card, a purchase plan) get a way back instead.
 */
export function PlanHeader({ month, afford }: { month: string; afford: React.ReactNode }) {
  const pathname = usePathname();

  if (pathname.startsWith("/plan/cards")) {
    const detail = pathname.startsWith("/plan/cards/");
    return (
      <ScreenHeader
        title={detail ? "Card" : "Cards"}
        back={detail ? { href: "/plan/cards", label: "Cards" } : { href: "/accounts", label: "Accounts" }}
      />
    );
  }
  if (pathname.startsWith("/plan/purchases/")) {
    return <ScreenHeader title="Purchase" back={{ href: "/plan/purchases", label: "Purchases" }} />;
  }

  const group = SECTION_GROUPS.find((g) => g.sections.some((s) => s.href === pathname));
  // Only `/plan` and `/plan/recurring` miss a group, and both redirect before rendering.
  if (!group) return null;

  return (
    <>
      <ScreenHeader title={group.title} eyebrow={<span className="hidden lg:inline">{month}</span>}>
        {group.tab === "/plan/forecast" ? afford : null}
      </ScreenHeader>
      <ChipRow label={`${group.title} sections`} className="lg:pb-5">
        {group.sections.map((s) => (
          <ChipLink key={s.href} href={s.href} selected={s.href === pathname}>
            {s.title}
          </ChipLink>
        ))}
      </ChipRow>
    </>
  );
}
