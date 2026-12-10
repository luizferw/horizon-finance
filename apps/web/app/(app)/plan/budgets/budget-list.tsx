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
import { ListCard, ListItem, ListItemActions } from "@/components/horizon/list";
import { BudgetRow as BudgetRowParts } from "@/components/plan/sections";
import { EditBudgetDialog } from "./edit-budget-dialog";
import type { PaymentCardOption } from "./paid-with-field";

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
  paidWith: string;
  paidWithLabel: string;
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
  cards,
  locale,
}: {
  budgets: BudgetRow[];
  categories: CategoryOption[];
  cards: PaymentCardOption[];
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
    <>
      <ListCard>
        {budgets.map((budget) => {
          const money = (minor: number, currency: string) => formatMoney(minor, currency, { locale });
          return (
            <ListItem key={budget.id}>
              <BudgetRowParts budget={budget} money={money} />
              <ListItemActions>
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
              </ListItemActions>
            </ListItem>
          );
        })}
      </ListCard>
      {editing && (
        <EditBudgetDialog
          open
          onOpenChange={(open) => !open && setEditing(null)}
          budget={{
            id: editing.id,
            name: editing.name,
            plannedAmount: minorToMajor(editing.plannedMinor, editing.currencyCode),
            categoryIds: editing.categories.map((category) => category.id),
            paidWith: editing.paidWith,
          }}
          categories={categories}
          cards={cards}
        />
      )}
    </>
  );
}
