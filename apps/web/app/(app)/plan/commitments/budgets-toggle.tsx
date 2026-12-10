"use client";

import * as React from "react";
import { Switch } from "@/components/ui/switch";

/**
 * Whether budget estimates join Commitments. One state for the whole page:
 * every month's card carries the switch, and flipping any of them flips them
 * all. The server sends both sets of figures, so flipping it never refetches;
 * `?budgets=1` mirrors it so a reload keeps the choice.
 */
const BudgetsContext = React.createContext<{ on: boolean; set: (on: boolean) => void } | null>(null);

export function BudgetsToggleProvider({ initial, children }: { initial: boolean; children: React.ReactNode }) {
  const [on, setOn] = React.useState(initial);
  const set = React.useCallback((next: boolean) => {
    setOn(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("budgets", "1");
    else url.searchParams.delete("budgets");
    window.history.replaceState(window.history.state, "", url);
  }, []);
  const value = React.useMemo(() => ({ on, set }), [on, set]);
  return <BudgetsContext.Provider value={value}>{children}</BudgetsContext.Provider>;
}

export function useIncludeBudgets() {
  const context = React.useContext(BudgetsContext);
  if (!context) throw new Error("useIncludeBudgets needs a BudgetsToggleProvider");
  return context;
}

/** The switch itself, as it sits in each month's card. */
export function IncludeBudgetsSwitch({ id }: { id: string }) {
  const { on, set } = useIncludeBudgets();
  return (
    <label htmlFor={id} className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-base text-ink">
      Include budgets
      <Switch id={id} checked={on} onCheckedChange={set} />
    </label>
  );
}

/** Renders its children only when budgets are on (`when="on"`) or off (`when="off"`). */
export function WhenBudgets({ when, children }: { when: "on" | "off"; children: React.ReactNode }) {
  const { on } = useIncludeBudgets();
  return (when === "on") === on ? <>{children}</> : null;
}
