"use client";

import { usePathname } from "next/navigation";
import { ChipLink, ChipRow, ScreenHeader } from "@/components/horizon/kit";
import { MORE_NAV } from "@/components/app-shell/nav";

const SECTIONS = [
  { href: "/plan/cards", label: "Cards" },
  { href: "/plan/bills", label: "Bills" },
  { href: "/plan/budgets", label: "Budgets" },
  { href: "/plan/goals", label: "Goals" },
];

/**
 * Plan's header. The four sections (Cards, Bills, Budgets, Goals) share the
 * large "Plan" title and the chip row; `/plan` itself shows all four at once.
 * Plan's secondary screens (Recurring, Purchases, …) get their own title and a
 * way back instead.
 */
export function PlanHeader({ month, afford }: { month: string; afford: React.ReactNode }) {
  const pathname = usePathname();
  const section = SECTIONS.find((s) => pathname === s.href);
  const isOverview = pathname === "/plan";

  if (!section && !isOverview) {
    const more = [...MORE_NAV]
      .sort((a, b) => b.href.length - a.href.length)
      .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
    const cardDetail = pathname.startsWith("/plan/cards/");
    const title = cardDetail ? "Card" : (more?.title ?? "Plan");
    const back = cardDetail
      ? { href: "/plan/cards", label: "Cards" }
      : pathname.startsWith("/plan/purchases/")
        ? { href: "/plan/purchases", label: "Purchases" }
        : { href: "/plan", label: "Plan" };
    return <ScreenHeader title={title} back={back} />;
  }

  return (
    <>
      <ScreenHeader title="Plan" eyebrow={<span className="hidden lg:inline">{month}</span>}>
        {afford}
      </ScreenHeader>
      <ChipRow label="Plan sections" className={isOverview ? "lg:hidden" : "lg:pb-5"}>
        {SECTIONS.map((s) => (
          <ChipLink key={s.href} href={s.href} selected={s.href === section?.href}>
            {s.label}
          </ChipLink>
        ))}
      </ChipRow>
    </>
  );
}
