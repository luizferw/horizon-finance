"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { PRIMARY_NAV, activeTab } from "./nav";

/**
 * The phone's floating pill tab bar: 20 from the edges, the selected tab a
 * white pill, with a black fade under it so content scrolls out of sight
 * rather than colliding with it. Pads itself with the gesture-area inset.
 */
export function TabBar() {
  const pathname = usePathname();
  const current = activeTab(pathname);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 lg:hidden">
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-[calc(env(safe-area-inset-bottom)+100px)] bg-gradient-to-t from-black from-60% to-transparent"
      />
      <nav
        aria-label="Main"
        className="pointer-events-auto relative mx-5 mb-[calc(env(safe-area-inset-bottom)+18px)] flex h-[62px] items-center gap-1 rounded-full bg-tabbar p-1.5 shadow-[0_8px_24px_rgb(0_0_0/0.5)]"
      >
        {PRIMARY_NAV.map((item) => {
          const active = current === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-[50px] min-w-0 flex-1 items-center justify-center rounded-full px-1 text-[13px] transition-colors duration-[var(--duration-state)] outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink",
                active ? "bg-ink font-semibold text-black" : "font-medium text-ink-3 hover:text-ink",
              )}
            >
              <span className="truncate">{item.title}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
