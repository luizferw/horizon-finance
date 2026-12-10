"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Tick02Icon } from "@hugeicons/core-free-icons";
import { listBillPaymentCandidates, markBillPaid } from "@/modules/bills/mutations";
import { formatAbsAmount, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import {
  List,
  ListItem,
  ListItemButton,
  ListItemContent,
  ListItemDescription,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "@/components/horizon/list";
import { FlowAmount } from "@/components/horizon/flow-amount";

export interface PayableBill {
  id: string;
  name: string;
  expectedAmountMinor: number;
  currencyCode: string;
  accountId: string | null;
  direction?: "payable" | "receivable";
}

type Candidate = {
  id: string;
  date: string;
  amountMinor: number;
  description: string;
  merchant: string | null;
};

/**
 * A bill is only marked paid against the ledger rows that paid it (PRD R10):
 * transactions come from Open Finance alone, so this dialog links existing rows
 * — one or more, a bill may be paid in parts — and never records a payment of
 * its own. With nothing to pick, the bill stays open until the bank row arrives.
 */
export function MarkBillPaidDialog({
  bill,
  open,
  onOpenChange,
}: {
  bill: PayableBill;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [candidates, setCandidates] = React.useState<Candidate[]>([]);
  // The list mounts this dialog per bill, so state starts fresh each time.
  const [loadingCandidates, setLoadingCandidates] = React.useState(true);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    listBillPaymentCandidates(bill.id)
      .then(setCandidates)
      .catch(() => toast.error("Could not load candidate transactions"))
      .finally(() => setLoadingCandidates(false));
  }, [open, bill.id]);

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (selected.length === 0) return;
    setSubmitting(true);
    try {
      await markBillPaid({ billId: bill.id, transactionIds: selected });
      toast.success(`${bill.name} marked ${bill.direction === "receivable" ? "received" : "paid"}`);
      onOpenChange(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark bill paid");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="lg:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Mark &quot;{bill.name}&quot; {bill.direction === "receivable" ? "received" : "paid"}
          </DialogTitle>
          <DialogDescription>
            Pick the transaction(s) that {bill.direction === "receivable" ? "brought it in" : "paid it"} — expected{" "}
            {formatAbsAmount(bill.expectedAmountMinor, bill.currencyCode)}. Transactions
            come only from Open Finance; if the payment hasn&apos;t synced yet, leave the
            bill open until it does.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {loadingCandidates && (
            <p className="text-xs text-muted-foreground">Loading transactions…</p>
          )}
          {!loadingCandidates && candidates.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No unlinked {bill.direction === "receivable" ? "incoming" : "outgoing"} transaction{bill.accountId ? " on this bill's account" : ""}{" "}
              yet. The bill stays open until its payment arrives from Open Finance.
            </p>
          )}
          {!loadingCandidates && candidates.length > 0 && (
            <Field>
              <FieldLabel>
                Transactions{selected.length > 0 ? ` · ${selected.length} selected` : ""}
              </FieldLabel>
              <div className="max-h-[min(18rem,45svh)] overflow-y-auto overscroll-contain rounded-[18px] bg-raised/40 px-3 py-2">
                <List>
                  {candidates.map((candidate) => {
                    const isSelected = selected.includes(candidate.id);
                    return (
                      <ListItem key={candidate.id} selected={isSelected}>
                        <ListItemButton
                          aria-pressed={isSelected}
                          onClick={() => toggle(candidate.id)}
                          className={cn(isSelected && "bg-raised")}
                        >
                          <ListItemContent>
                            <ListItemTitle className="text-[15px]">
                              {candidate.merchant || candidate.description}
                            </ListItemTitle>
                            <ListItemDescription>{formatDate(candidate.date)}</ListItemDescription>
                          </ListItemContent>
                          <ListItemTrailing>
                            <ListItemValue className="text-[15px]">
                              <FlowAmount signedMinor={candidate.amountMinor} currencyCode={bill.currencyCode} />
                            </ListItemValue>
                          </ListItemTrailing>
                          <HugeiconsIcon
                            icon={Tick02Icon}
                            className={cn("size-4 shrink-0 text-ink", !isSelected && "invisible")}
                          />
                        </ListItemButton>
                      </ListItem>
                    );
                  })}
                </List>
              </div>
            </Field>
          )}

          <Button type="submit" disabled={submitting || selected.length === 0}>
            {submitting && <Spinner />}
            {bill.direction === "receivable" ? "Mark received" : "Mark paid"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
