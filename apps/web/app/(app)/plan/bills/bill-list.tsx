"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { MoreVerticalIcon, PencilEdit02Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import type { BillState } from "@horizon/domain";
import { deleteBill, updateBill } from "@/modules/bills/mutations";
import { formatDayMonth, formatMoney, formatWeekdayDay } from "@/lib/format";
import type { CategoryOption } from "@/components/transactions/category-picker";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dot, ItemRow, Panel, RuleList } from "@/components/horizon/kit";
import { EditBillDialog } from "./edit-bill-dialog";
import { MarkBillPaidDialog } from "./mark-bill-paid-dialog";

export interface BillRow {
  id: string;
  name: string;
  expectedAmountMinor: number;
  currencyCode: string;
  recurrence: "weekly" | "monthly" | "quarterly" | "yearly";
  nextDueDate: string;
  lastPaidDate: string | null;
  isActive: boolean;
  amountStrategy: "fixed" | "variable";
  accountId: string | null;
  accountName: string | null;
  categoryId: string | null;
  category: { id: string; name: string; color: string | null } | null;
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
    if (bill.lastPaidDate && bill.lastPaidDate.slice(0, 7) === today.slice(0, 7)) {
      return `Paid ${formatDayMonth(bill.lastPaidDate)}${bill.accountName ? ` · ${bill.accountName}` : ""}`;
    }
    return `Due ${formatWeekdayDay(bill.nextDueDate)} · ${bill.recurrence}`;
  }

  return (
    <Panel className="gap-3.5">
      <RuleList gap="gap-3.5">
        {bills.map((bill) => {
          const paid =
            bill.state !== "overdue" &&
            !!bill.lastPaidDate &&
            bill.lastPaidDate.slice(0, 7) === today.slice(0, 7);
          return (
            <div key={bill.id} className="flex items-center gap-2">
              <ItemRow
                className="min-w-0 flex-1"
                leading={bill.category ? <Dot color={bill.category.color} seed={bill.category.name} /> : undefined}
                title={bill.name}
                subtitle={<span className={bill.state === "overdue" ? "text-ink" : undefined}>{subtitle(bill)}</span>}
                value={formatMoney(bill.expectedAmountMinor, bill.currencyCode, { locale })}
                note={paid ? "Paid" : bill.amountStrategy === "variable" ? "Varies" : undefined}
                muted={!bill.isActive}
              />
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
                      Mark paid…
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
            </div>
          );
        })}
      </RuleList>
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
    </Panel>
  );
}
