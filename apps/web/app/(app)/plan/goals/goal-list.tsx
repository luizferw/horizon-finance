"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { contributeToGoal, deleteGoal } from "@/modules/goals/mutations";
import type { GoalTrajectory as GoalTrajectoryView } from "@/modules/future/queries";
import { GoalRow as TrajectoryRow, moneyIn } from "@/components/plan/sections";
import { ListCard, ListItem } from "@/components/horizon/list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { EditGoalDialog } from "./edit-goal-dialog";

export interface GoalRow {
  id: string;
  name: string;
  targetAmountMinor: number;
  currentAmountMinor: number;
  currencyCode: string;
  accountId: string | null;
  targetDate: string | null;
  achievedAt: string | null;
  createdAt: Date;
  accountName: string | null;
  monthlyContributionMinor: number | null;
  contributionDay: number | null;
  /** The engine's read of this month's "pay yourself first", when there is one. */
  saving: {
    /** Why it is not in the forecast, in words; null when it is. */
    blocker: string | null;
    cycle: { occurrenceDate: string; expectedMinor: number; savedMinor: number; remainingMinor: number; status: string } | null;
  } | null;
}

function savingLine(goal: GoalRow, money: (minor: number, code: string) => string) {
  if (!goal.saving || goal.monthlyContributionMinor === null) return null;
  const plan = `Save ${money(goal.monthlyContributionMinor, goal.currencyCode)} on day ${goal.contributionDay}`;
  if (goal.saving.blocker) return `${plan} · ${goal.saving.blocker}`;
  const cycle = goal.saving.cycle;
  if (!cycle) return `${plan} into ${goal.accountName ?? "its account"}`;
  if (cycle.status === "SAVED") return `${plan} · this month saved`;
  if (cycle.status === "EXPECTED") return `${plan} · next on ${cycle.occurrenceDate.slice(8, 10)}/${cycle.occurrenceDate.slice(5, 7)}`;
  return `${plan} · ${money(cycle.remainingMinor, goal.currencyCode)} still to move to ${goal.accountName ?? "its account"}`;
}

export function GoalList({
  goals,
  accounts,
  trajectories,
  locale,
}: {
  goals: GoalRow[];
  accounts: Array<{ id: string; name: string }>;
  /** The engine's read of each goal (pace, status), by goal id. */
  trajectories: Record<string, GoalTrajectoryView>;
  locale: string;
}) {
  const money = moneyIn(locale);
  const router = useRouter();
  const [amounts, setAmounts] = React.useState<Record<string, string>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  function contribute(goal: GoalRow) {
    const amount = Number(amounts[goal.id] ?? "");
    if (!Number.isFinite(amount) || amount === 0) {
      toast.error("Enter a non-zero contribution");
      return;
    }
    setBusyId(goal.id);
    startTransition(async () => {
      try {
        await contributeToGoal(goal.id, amount);
        toast.success(`${goal.name} updated`);
        setAmounts((next) => ({ ...next, [goal.id]: "" }));
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not update goal");
      } finally {
        setBusyId(null);
      }
    });
  }

  function remove(goal: GoalRow) {
    setBusyId(goal.id);
    startTransition(async () => {
      try {
        await deleteGoal(goal.id);
        toast.success(`${goal.name} deleted`);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not delete goal");
      } finally {
        setBusyId(null);
      }
    });
  }

  return (
    <ListCard>
        {goals.map((goal) => {
          const trajectory = trajectories[goal.id];
          const busy = isPending && busyId === goal.id;
          return (
            <ListItem key={goal.id} className="flex-col items-stretch gap-3">
              {trajectory ? (
                <div className="flex min-w-0 items-center gap-3">
                  <TrajectoryRow goal={trajectory} money={money} />
                </div>
              ) : (
                <p className="truncate text-base font-semibold text-ink">{goal.name}</p>
              )}
              {savingLine(goal, money) && (
                <p className="text-[13px] font-medium text-ink-2">{savingLine(goal, money)}</p>
              )}
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="Add or withdraw"
                  aria-label={`Add to or withdraw from ${goal.name}`}
                  className="h-[42px] min-w-0 flex-1 rounded-full px-4 text-[15px] lg:max-w-56 lg:flex-none"
                  value={amounts[goal.id] ?? ""}
                  onChange={(e) => setAmounts((n) => ({ ...n, [goal.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") contribute(goal);
                  }}
                />
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => contribute(goal)}>
                  {busy && <Spinner />}
                  Save
                </Button>
                <span className="hidden flex-1 lg:block" />
                <EditGoalDialog
                  goal={{
                    id: goal.id,
                    name: goal.name,
                    targetAmountMinor: goal.targetAmountMinor,
                    currencyCode: goal.currencyCode,
                    accountId: goal.accountId,
                    targetDate: goal.targetDate,
                    monthlyContributionMinor: goal.monthlyContributionMinor,
                    contributionDay: goal.contributionDay,
                  }}
                  accounts={accounts}
                />
                <Button variant="ghost" size="icon-sm" disabled={busy} onClick={() => remove(goal)} aria-label={`Delete ${goal.name}`}>
                  <HugeiconsIcon icon={Delete02Icon} />
                </Button>
              </div>
            </ListItem>
          );
        })}
    </ListCard>
  );
}
