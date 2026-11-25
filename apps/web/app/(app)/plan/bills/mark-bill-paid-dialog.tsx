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

export interface PayableBill {
  id: string;
  name: string;
  expectedAmountMinor: number;
  currencyCode: string;
  accountId: string | null;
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
      toast.success(`${bill.name} marked paid`);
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
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Mark &quot;{bill.name}&quot; paid</DialogTitle>
          <DialogDescription>
            Pick the transaction(s) that paid it — expected{" "}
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
              No unlinked outgoing transaction{bill.accountId ? " on this bill's account" : ""}{" "}
              yet. The bill stays open until its payment arrives from Open Finance.
            </p>
          )}
          {!loadingCandidates && candidates.length > 0 && (
            <Field>
              <FieldLabel>
                Transactions{selected.length > 0 ? ` · ${selected.length} selected` : ""}
              </FieldLabel>
              <ul className="max-h-72 divide-y divide-dashed overflow-y-auto rounded-lg border">
                {candidates.map((candidate) => {
                  const isSelected = selected.includes(candidate.id);
                  return (
                    <li key={candidate.id}>
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggle(candidate.id)}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted",
                          isSelected && "bg-muted",
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">
                            {candidate.merchant || candidate.description}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatDate(candidate.date)}
                          </span>
                        </span>
                        <span className="font-amount shrink-0 text-sm">
                          {formatAbsAmount(candidate.amountMinor, bill.currencyCode)}
                        </span>
                        <HugeiconsIcon
                          icon={Tick02Icon}
                          className={cn(
                            "size-4 shrink-0 text-primary",
                            !isSelected && "invisible",
                          )}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Field>
          )}

          <Button type="submit" disabled={submitting || selected.length === 0}>
            {submitting && <Spinner />}
            Mark paid
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
