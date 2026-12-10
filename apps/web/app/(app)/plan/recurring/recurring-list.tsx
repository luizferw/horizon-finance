"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { MoreVerticalIcon } from "@hugeicons/core-free-icons";
import { deleteRecurring, setRecurringActive } from "@/modules/recurring/mutations";
import { formatAbsAmount, formatDate, formatRelativeDays } from "@/lib/format";
import { daysBetween, todayIso } from "@horizon/domain";
import type { CategoryOption } from "@/components/transactions/category-picker";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dot } from "@/components/horizon/kit";
import {
  ListCard,
  ListItem,
  ListItemActions,
  ListItemContent,
  ListItemDescription,
  ListItemLeading,
  ListItemNote,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "@/components/horizon/list";
import { EditRecurringDialog } from "./edit-recurring-dialog";

export interface RecurringRow {
  id: string;
  name: string;
  /** Widened because the column reuses the shared transaction enum — see EDITABLE_TYPES. */
  type: "income" | "expense" | "transfer" | "adjustment" | "opening_balance";
  accountId: string;
  transferAccountId: string | null;
  categoryId: string | null;
  amountMinor: number;
  currencyCode: string;
  description: string;
  interval: "weekly" | "monthly" | "quarterly" | "yearly";
  nextRunDate: string;
  lastRunDate: string | null;
  isActive: boolean;
  accountName: string;
  category: { id: string; name: string; color: string | null } | null;
}

const TYPE_LABEL: Record<string, string> = {
  income: "Income",
  expense: "Expense",
  transfer: "Transfer",
};

/**
 * `createRecurring` and `updateRecurring` only ever write these three, but the
 * column reuses the shared transaction enum, so the row type is wider than the
 * form can represent. A row outside them could only come from a hand-written
 * insert; hide the edit affordance rather than let the form rewrite its type.
 */
const EDITABLE_TYPES = new Set(["income", "expense", "transfer"]);

function editableRecurring(row: RecurringRow) {
  return EDITABLE_TYPES.has(row.type)
    ? (row as RecurringRow & { type: "income" | "expense" | "transfer" })
    : null;
}

export function RecurringList({
  items,
  accounts,
  categories,
}: {
  items: RecurringRow[];
  accounts: Array<{ id: string; name: string }>;
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();
  const today = todayIso();
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const editing = items.map(editableRecurring).find((row) => row?.id === editingId) ?? null;

  function act(id: string, action: () => Promise<unknown>, message: string) {
    setBusyId(id);
    startTransition(async () => {
      try {
        await action();
        toast.success(message);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Action failed");
      } finally {
        setBusyId(null);
      }
    });
  }

  return (
    <ListCard>
      {items.map((item) => {
        const days = daysBetween(today, item.nextRunDate);
        const isDue = item.isActive && days <= 0;
        const editable = editableRecurring(item);
        return (
          <ListItem key={item.id} muted={!item.isActive}>
            {item.category && (
              <ListItemLeading>
                <Dot color={item.category.color} seed={item.category.name} />
              </ListItemLeading>
            )}
            <ListItemContent>
              <ListItemTitle badge={isDue ? "Due" : undefined}>{item.name}</ListItemTitle>
              <ListItemDescription>
                {TYPE_LABEL[item.type] ?? item.type} · {item.interval} · next {formatRelativeDays(days)}
              </ListItemDescription>
              <ListItemDescription>
                {formatDate(item.nextRunDate)} · {item.accountName}
              </ListItemDescription>
            </ListItemContent>
            <ListItemTrailing>
              <ListItemValue>
                {item.type === "income" ? "+" : ""}
                {formatAbsAmount(item.amountMinor, item.currencyCode)}
              </ListItemValue>
              {!item.isActive ? (
                <ListItemNote>Paused</ListItemNote>
              ) : (
                item.category && <ListItemNote className="hidden sm:block">{item.category.name}</ListItemNote>
              )}
            </ListItemTrailing>
            <ListItemActions>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" disabled={isPending && busyId === item.id}>
                    <HugeiconsIcon icon={MoreVerticalIcon} />
                    <span className="sr-only">Recurring actions</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {editable && (
                    <DropdownMenuItem onClick={() => setEditingId(item.id)}>Edit</DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onClick={() =>
                      act(
                        item.id,
                        () => setRecurringActive(item.id, !item.isActive),
                        item.isActive ? "Recurring item paused" : "Recurring item resumed",
                      )
                    }
                  >
                    {item.isActive ? "Pause" : "Resume"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => act(item.id, () => deleteRecurring(item.id), "Recurring item deleted")}
                  >
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </ListItemActions>
          </ListItem>
        );
      })}
      {editing && (
        <EditRecurringDialog
          open
          onOpenChange={(open) => !open && setEditingId(null)}
          item={{
            id: editing.id,
            name: editing.name,
            type: editing.type,
            accountId: editing.accountId,
            transferAccountId: editing.transferAccountId,
            categoryId: editing.categoryId,
            amountMinor: editing.amountMinor,
            currencyCode: editing.currencyCode,
            description: editing.description,
            interval: editing.interval,
            nextRunDate: editing.nextRunDate,
          }}
          accounts={accounts}
          categories={categories}
        />
      )}
    </ListCard>
  );
}
