"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { MoreVerticalIcon, PencilEdit02Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import type { BillState } from "@horizon/domain";
import { deleteBill, updateBill } from "@/modules/bills/mutations";
import { formatDayMonth, formatWeekdayDay } from "@/lib/format";
import type { CategoryOption } from "@/components/transactions/category-picker";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CategoryAvatar } from "@/components/horizon/kit";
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
import { EditBillDialog } from "./edit-bill-dialog";
import { MarkBillPaidDialog } from "./mark-bill-paid-dialog";
import { FlowAmount } from "@/components/horizon/flow-amount";

export interface BillRow {
  id: string;
  name: string;
  direction: "payable" | "receivable";
  expectedAmountMinor: number;
  currencyCode: string;
  recurrence: "weekly" | "monthly" | "quarterly" | "yearly" | "once";
  remainingPayments: number | null;
  nextDueDate: string;
  lastPaidDate: string | null;
  isActive: boolean;
  amountStrategy: "fixed" | "variable";
  accountId: string | null;
  accountName: string | null;
  categoryId: string | null;
  category: { id: string; name: string; color: string | null } | null;
  autoPayText: string | null;
  notes: string | null;
  state: BillState;
  daysUntilDue: number;
}

export function BillList({
  bills,
  accounts,
  categories,
  today,
  locale,
}: {
  today: string;
  locale: string;
  bills: BillRow[];
  accounts: Array<{ id: string; name: string }>;
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [editingBill, setEditingBill] = React.useState<BillRow | null>(null);
  const [payingBill, setPayingBill] = React.useState<BillRow | null>(null);

  function markPaid(bill: BillRow) {
    // Every bill, fixed or variable, is paid by ledger rows the user points at
    // (PRD R10) — there is no one-click "paid" without evidence.
    setPayingBill(bill);
  }

  function act(billId: string, action: () => Promise<unknown>, message: string) {
    setBusyId(billId);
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

  function subtitle(bill: BillRow) {
    if (bill.state === "inactive") return "Paused";
    if (bill.state === "overdue") {
      const late = -bill.daysUntilDue;
      return `${late} ${late === 1 ? "day" : "days"} late · ${formatDayMonth(bill.nextDueDate)}`;
    }
    const receivable = bill.direction === "receivable";
    if (bill.lastPaidDate && bill.lastPaidDate.slice(0, 7) === today.slice(0, 7)) {
      return `${receivable ? "Received" : "Paid"} ${formatDayMonth(bill.lastPaidDate)}${bill.accountName ? ` · ${bill.accountName}` : ""}`;
    }
    const cadence =
      bill.recurrence === "once"
        ? "one-off"
        : `${bill.recurrence}${bill.remainingPayments === null ? "" : ` · ${bill.remainingPayments} left`}`;
    return `${receivable ? "Expected" : "Due"} ${formatWeekdayDay(bill.nextDueDate)} · ${cadence}${bill.autoPayText ? " · auto" : ""}`;
  }

  return (
    <>
      <ListCard>
        {bills.map((bill) => {
          const paid =
            bill.state !== "overdue" &&
            !!bill.lastPaidDate &&
            bill.lastPaidDate.slice(0, 7) === today.slice(0, 7);
          const receivable = bill.direction === "receivable";
          const note = paid
            ? receivable
              ? "Received"
              : "Paid"
            : bill.amountStrategy === "variable"
              ? "Varies"
              : undefined;
          return (
            <ListItem key={bill.id} muted={!bill.isActive}>
              {bill.category && (
                <ListItemLeading>
                  <CategoryAvatar color={bill.category.color} seed={bill.category.name} />
                </ListItemLeading>
              )}
              <ListItemContent>
                <ListItemTitle>{bill.name}</ListItemTitle>
                <ListItemDescription className={bill.state === "overdue" ? "text-ink" : undefined}>
                  {subtitle(bill)}
                </ListItemDescription>
              </ListItemContent>
              <ListItemTrailing>
                <ListItemValue>
                  <FlowAmount
                    signedMinor={receivable ? bill.expectedAmountMinor : -bill.expectedAmountMinor}
                    currencyCode={bill.currencyCode}
                    locale={locale}
                  />
                </ListItemValue>
                {note && <ListItemNote>{note}</ListItemNote>}
              </ListItemTrailing>
              <ListItemActions>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${bill.name}`} disabled={isPending && busyId === bill.id}>
                    <HugeiconsIcon icon={MoreVerticalIcon} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {bill.isActive && (
                    <DropdownMenuItem onClick={() => markPaid(bill)}>
                      <HugeiconsIcon icon={Tick02Icon} />
                      {bill.direction === "receivable" ? "Mark received…" : "Mark paid…"}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => setEditingBill(bill)}>
                    <HugeiconsIcon icon={PencilEdit02Icon} />
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      act(
                        bill.id,
                        () => updateBill(bill.id, { isActive: !bill.isActive }),
                        bill.isActive ? "Bill paused" : "Bill resumed",
                      )
                    }
                  >
                    {bill.isActive ? "Pause" : "Resume"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      const next = bill.amountStrategy === "fixed" ? "variable" : "fixed";
                      act(bill.id, () => updateBill(bill.id, { amountStrategy: next }), `${bill.name} set to ${next}`);
                    }}
                  >
                    {bill.amountStrategy === "fixed" ? "Mark as variable" : "Mark as fixed"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => act(bill.id, () => deleteBill(bill.id), "Bill deleted")}
                  >
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              </ListItemActions>
            </ListItem>
          );
        })}
      </ListCard>
      {editingBill && (
        <EditBillDialog
          bill={editingBill}
          open={!!editingBill}
          onOpenChange={(open) => {
            if (!open) setEditingBill(null);
          }}
          accounts={accounts}
          categories={categories}
        />
      )}
      {payingBill && (
        <MarkBillPaidDialog
          bill={payingBill}
          open={!!payingBill}
          onOpenChange={(open) => {
            if (!open) setPayingBill(null);
          }}
        />
      )}
    </>
  );
}
