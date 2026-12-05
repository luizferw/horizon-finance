"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { HorizonMark } from "@/components/horizon/kit";
import { BRAND_SHORT } from "@/lib/brand";
import { MORE_NAV, PRIMARY_NAV, SETTINGS_NAV, activeHref, activeTab } from "./nav";

/**
 * The desktop sidebar that replaces the tab bar: the mark and name, the four
 * tabs as pills, a quiet "More" list of every secondary screen, and Settings
 * pinned to the bottom.
 */
export function DesktopSidebar() {
  const pathname = usePathname();
  const tab = activeTab(pathname);
  const exact = activeHref(pathname);

  return (
    <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col gap-1.5 overflow-y-auto px-4 py-7 lg:flex">
      <Link
        href="/overview"
        className="mb-6 flex items-center gap-3 rounded-full px-3 outline-none focus-visible:outline-2 focus-visible:outline-ink"
      >
        <HorizonMark size={28} />
        <span className="text-lg font-bold tracking-[-0.4px] text-ink">{BRAND_SHORT}</span>
      </Link>

      <nav aria-label="Main" className="flex flex-col gap-1.5">
        {PRIMARY_NAV.map((item) => (
          <SidebarLink
            key={item.href}
            href={item.href}
            active={tab === item.href && !isMore(exact)}
          >
            {item.title}
          </SidebarLink>
        ))}
      </nav>

      <div className="min-h-6 flex-1" />

      <nav aria-label="More" className="flex flex-col pb-3">
        <p className="px-[18px] pb-1 text-[13px] font-medium text-ink-3">More</p>
        {MORE_NAV.map((item) => {
          const active = exact === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-10 items-center rounded-full px-[18px] text-[13px] font-medium outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink",
                active ? "bg-raised text-ink" : "text-ink-3 hover:text-ink",
              )}
            >
              {item.title}
            </Link>
          );
        })}
      </nav>

      <SidebarLink href={SETTINGS_NAV.href} active={exact === SETTINGS_NAV.href}>
        {SETTINGS_NAV.title}
      </SidebarLink>
    </aside>
  );
}

function isMore(href: string | undefined) {
  return !!href && MORE_NAV.some((item) => item.href === href);
}

function SidebarLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-12 shrink-0 items-center rounded-full px-[18px] text-base outline-none transition-colors duration-[var(--duration-state)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink",
        active ? "bg-ink font-semibold text-black" : "font-medium text-ink-3 hover:bg-card hover:text-ink",
      )}
    >
      {children}
    </Link>
  );
}
