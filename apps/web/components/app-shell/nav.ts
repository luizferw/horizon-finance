export interface NavItem {
  title: string;
  href: string;
  /** Other path prefixes that belong to this tab. */
  match?: string[];
}

/**
 * The four tabs. Labels are the product's words; the URLs are the ones that
 * already existed, so old links and bookmarks keep working.
 */
export const PRIMARY_NAV: NavItem[] = [
  { title: "Today", href: "/overview" },
  { title: "Activity", href: "/transactions" },
  { title: "Plan", href: "/plan" },
  { title: "Accounts", href: "/accounts" },
];

/**
 * Everything else the app can do. Listed in Settings on a phone and under a
 * quiet "More" group in the desktop sidebar, so no screen is orphaned.
 */
export const MORE_NAV: NavItem[] = [
  { title: "Forecast", href: "/plan/forecast" },
  { title: "Recurring", href: "/plan/recurring" },
  { title: "Commitments", href: "/plan/commitments" },
  { title: "Purchases", href: "/plan/purchases" },
  { title: "Reserves", href: "/plan/reserves" },
  { title: "Reports", href: "/reports" },
  { title: "Automations", href: "/automations" },
  { title: "Ask", href: "/ask" },
  { title: "Import", href: "/transactions/import" },
];

export const SETTINGS_NAV: NavItem = { title: "Settings", href: "/settings" };

const ALL: NavItem[] = [...PRIMARY_NAV, ...MORE_NAV, SETTINGS_NAV];

function matches(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The nav entry a path belongs to. Longest prefix wins, so `/plan/recurring`
 * lights Recurring rather than Plan, and `/transactions/import` lights Import.
 */
export function activeHref(pathname: string): string | undefined {
  let best: string | undefined;
  for (const item of ALL) {
    if (matches(pathname, item.href) && item.href.length > (best?.length ?? -1)) best = item.href;
  }
  return best;
}

/** The tab a path lives under — a "More" page still belongs to a tab for the tab bar. */
export function activeTab(pathname: string): string | undefined {
  const href = activeHref(pathname);
  if (!href) return undefined;
  if (PRIMARY_NAV.some((item) => item.href === href)) return href;
  if (href.startsWith("/plan")) return "/plan";
  if (href.startsWith("/transactions")) return "/transactions";
  return undefined;
}
