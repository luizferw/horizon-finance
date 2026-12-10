export interface NavItem {
  title: string;
  href: string;
  /** Other path prefixes that belong to this tab. */
  match?: string[];
}

/**
 * The four tabs, one question each: what can I spend now (Today), what
 * happened (Activity), what is already spoken for (Commitments), and where
 * am I heading (Future). Every other screen belongs to one of them.
 */
export const PRIMARY_NAV: NavItem[] = [
  { title: "Today", href: "/overview" },
  { title: "Activity", href: "/transactions", match: ["/reports"] },
  {
    title: "Commitments",
    href: "/plan/commitments",
    match: ["/plan/bills", "/plan/installments", "/plan/budgets", "/plan"],
  },
  { title: "Future", href: "/plan/forecast", match: ["/plan/goals", "/plan/reserves", "/plan/purchases"] },
];

/**
 * Outside the tabs: the accounts (cards included) and the automations.
 * Listed in Settings on a phone and under a quiet "More" group in the
 * desktop sidebar, so no screen is orphaned.
 */
export const MORE_NAV: NavItem[] = [
  { title: "Accounts", href: "/accounts", match: ["/plan/cards"] },
  { title: "Automations", href: "/automations" },
];

export const SETTINGS_NAV: NavItem = { title: "Settings", href: "/settings" };

/**
 * The screens a tab groups, shown as chips under its title. The first chip is
 * the tab's own screen.
 */
export const SECTION_GROUPS: { tab: string; title: string; sections: NavItem[] }[] = [
  {
    tab: "/plan/commitments",
    title: "Commitments",
    sections: [
      { title: "By month", href: "/plan/commitments" },
      { title: "Bills", href: "/plan/bills" },
      { title: "Installments", href: "/plan/installments" },
      { title: "Budgets", href: "/plan/budgets" },
    ],
  },
  {
    tab: "/plan/forecast",
    title: "Future",
    sections: [
      { title: "Forecast", href: "/plan/forecast" },
      { title: "Goals & reserves", href: "/plan/goals" },
      { title: "Purchases", href: "/plan/purchases" },
    ],
  },
];

const ALL: NavItem[] = [...PRIMARY_NAV, ...MORE_NAV, SETTINGS_NAV];

function matches(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function prefixes(item: NavItem) {
  return [item.href, ...(item.match ?? [])];
}

/**
 * The nav entry a path belongs to. Longest matching prefix wins, so
 * `/plan/cards/x` lights Accounts rather than Commitments' `/plan`.
 */
export function activeHref(pathname: string): string | undefined {
  let best: { href: string; length: number } | undefined;
  for (const item of ALL) {
    for (const prefix of prefixes(item)) {
      if (matches(pathname, prefix) && prefix.length > (best?.length ?? -1)) {
        best = { href: item.href, length: prefix.length };
      }
    }
  }
  return best?.href;
}

/** The tab a path lives under, if it lives under one. */
export function activeTab(pathname: string): string | undefined {
  const href = activeHref(pathname);
  return PRIMARY_NAV.some((item) => item.href === href) ? href : undefined;
}
