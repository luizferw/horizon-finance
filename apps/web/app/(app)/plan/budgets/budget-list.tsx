"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Archive01Icon, MoreVerticalIcon } from "@hugeicons/core-free-icons";
import { minorToMajor } from "@horizon/domain";
import { archiveBudget } from "@/modules/budgets/mutations";
import { formatMoney } from "@/lib/format";
import type { CategoryOption } from "@/components/transactions/category-picker";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Bar, Dot, Panel, RuleList } from "@/components/horizon/kit";
import { cn } from "@/lib/utils";
import { EditBudgetDialog } from "./edit-budget-dialog";

export interface BudgetRow {
  id: string;
  name: string;
  plannedMinor: number;
  spentMinor: number;
  remainingMinor: number;
  ratio: number;
  isOver: boolean;
  isNearLimit: boolean;
  currencyCode: string;
  hasPeriod: boolean;
  categories: Array<{ id: string; name: string; color: string | null }>;
}

/**
 * Renders the month's budget cards with edit/archive controls. Archiving is
 * immediate — `listBudgetsWithProgress` already excludes archived budgets,
 * so there is nothing to undo from here once it succeeds.
 */
export function BudgetList({
  budgets,
  categories,
  locale,
}: {
  budgets: BudgetRow[];
  categories: CategoryOption[];
  locale: string;
}) {
  const [editing, setEditing] = React.useState<BudgetRow | null>(null);
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  function archive(budget: BudgetRow) {
    setBusyId(budget.id);
    startTransition(async () => {
      try {
        await archiveBudget(budget.id);
        toast.success(`${budget.name} archived`);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not archive the budget");
      } finally {
        setBusyId(null);
      }
    });
  }

  return (
    <Panel className="gap-4">
      <RuleList gap="gap-4">
        {budgets.map((budget) => {
          const color = budget.categories[0]?.color ?? null;
          const seed = budget.categories[0]?.name ?? null;
          const money = (minor: number) => formatMoney(minor, budget.currencyCode, { locale });
          return (
            <div key={budget.id} className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2.5">
                  <Dot color={color ?? (seed ? null : "ink")} seed={seed} />
                  <span className="truncate text-base font-semibold text-ink">{budget.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="text-base font-semibold text-ink tnum">{money(budget.spentMinor)}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${budget.name}`} disabled={isPending && busyId === budget.id}>
                        <HugeiconsIcon icon={MoreVerticalIcon} />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem onClick={() => setEditing(budget)}>Edit</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => archive(budget)}>
                        <HugeiconsIcon icon={Archive01Icon} />
                        Archive
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </span>
              </div>
              <Bar ratio={budget.ratio} color={color} seed={seed} label={`${budget.name}: ${Math.round(budget.ratio * 100)}% used`} />
              <div className="flex items-center justify-between gap-3 text-[13px] font-medium">
                <span className="text-ink-3">
                  of {money(budget.plannedMinor)}
                  {budget.categories.length > 1 ? ` · ${budget.categories.map((c) => c.name).join(", ")}` : ""}
                </span>
                <span className={cn("shrink-0 whitespace-nowrap", budget.isOver ? "text-ink" : "text-ink-3")}>
                  {!budget.hasPeriod
                    ? "No plan this month"
                    : budget.isOver
                      ? `${money(-budget.remainingMinor)} over`
                      : `${money(budget.remainingMinor)} left`}
                </span>
              </div>
            </div>
          );
        })}
      </RuleList>
      {editing && (
        <EditBudgetDialog
          open
          onOpenChange={(open) => !open && setEditing(null)}
          budget={{
            id: editing.id,
            name: editing.name,
            plannedAmount: minorToMajor(editing.plannedMinor, editing.currencyCode),
            categoryIds: editing.categories.map((category) => category.id),
          }}
          categories={categories}
        />
      )}
    </Panel>
  );
}
