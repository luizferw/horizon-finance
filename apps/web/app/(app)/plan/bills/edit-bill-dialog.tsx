"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { minorToMajor } from "@horizon/domain";
import { updateBill } from "@/modules/bills/mutations";
import { setBillAutoPay } from "@/modules/bills/autopay";
import { updateBillSchema } from "@/modules/bills/validators";
import type { CategoryOption } from "@/components/transactions/category-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { CategorySelect } from "@/components/transactions/category-select";
import { chipClass } from "@/components/horizon/kit";
import { Textarea } from "@/components/ui/textarea";

const RECURRENCES = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
  // A one-off payment: projected on its date, gone from the list once paid.
  { value: "once", label: "Just once" },
] as const;

const AMOUNT_STRATEGIES = [
  { value: "fixed", label: "Fixed", hint: "Always the same amount" },
  { value: "variable", label: "Variable", hint: "Changes each time — e.g. electricity" },
] as const;

export interface EditableBill {
  id: string;
  name: string;
  direction: "payable" | "receivable";
  expectedAmountMinor: number;
  currencyCode: string;
  recurrence: "weekly" | "monthly" | "quarterly" | "yearly" | "once";
  amountStrategy: "fixed" | "variable";
  remainingPayments: number | null;
  nextDueDate: string;
  accountId: string | null;
  categoryId: string | null;
  autoPayText: string | null;
  notes: string | null;
}

export function EditBillDialog({
  bill,
  open,
  onOpenChange,
  accounts,
  categories,
}: {
  bill: EditableBill;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Array<{ id: string; name: string }>;
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const [autoPayText, setAutoPayText] = React.useState(bill.autoPayText ?? "");
  const form = useForm({
    resolver: zodResolver(updateBillSchema),
    defaultValues: {
      name: bill.name,
      direction: bill.direction,
      expectedAmount: minorToMajor(bill.expectedAmountMinor, bill.currencyCode),
      recurrence: bill.recurrence,
      amountStrategy: bill.amountStrategy,
      remainingPayments: bill.remainingPayments,
      nextDueDate: bill.nextDueDate,
      accountId: bill.accountId,
      categoryId: bill.categoryId,
      notes: bill.notes ?? "",
    },
  });
  const errors = form.formState.errors;

  // Re-seed the form whenever a different bill is opened for editing.
  React.useEffect(() => {
    if (open) {
      form.reset({
        name: bill.name,
        direction: bill.direction,
        expectedAmount: minorToMajor(bill.expectedAmountMinor, bill.currencyCode),
        recurrence: bill.recurrence,
        amountStrategy: bill.amountStrategy,
        remainingPayments: bill.remainingPayments,
        nextDueDate: bill.nextDueDate,
        accountId: bill.accountId,
        categoryId: bill.categoryId,
          notes: bill.notes ?? "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, bill.id]);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await updateBill(bill.id, values);
      // Writing the rule again keeps its name in step with the bill's.
      const { settled } =
        autoPayText.trim() || bill.autoPayText
          ? await setBillAutoPay(bill.id, autoPayText)
          : { settled: 0 };
      toast.success(
        settled > 0 ? `${values.name ?? bill.name} updated and marked paid` : `${values.name ?? bill.name} updated`,
      );
      onOpenChange(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update the bill");
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="lg:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit bill</DialogTitle>
          <DialogDescription>
            Update the due date, amount, or where this bill is tracked.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Controller
              control={form.control}
              name="direction"
              render={({ field }) => (
                <div role="radiogroup" aria-label="Money in or out" className="flex gap-2">
                  {[
                    { value: "payable", label: "To pay" },
                    { value: "receivable", label: "To receive" },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={field.value === option.value}
                      onClick={() => field.onChange(option.value)}
                      className={chipClass(field.value === option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            />
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="edit-bill-name">Name</FieldLabel>
              <Input
                id="edit-bill-name"
                placeholder="e.g. Electricity"
                {...form.register("name")}
              />
              {errors.name && <FieldError>{errors.name.message}</FieldError>}
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.expectedAmount}>
                <FieldLabel htmlFor="edit-bill-amount">Expected amount</FieldLabel>
                <Input
                  id="edit-bill-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  placeholder="0.00"
                  {...form.register("expectedAmount")}
                />
                {errors.expectedAmount && (
                  <FieldError>{errors.expectedAmount.message}</FieldError>
                )}
              </Field>
              <Field data-invalid={!!errors.nextDueDate}>
                <FieldLabel htmlFor="edit-bill-date">Next due date</FieldLabel>
                <Input
                  id="edit-bill-date"
                  type="date"
                  {...form.register("nextDueDate", {
                    // An empty date input submits "", which fails the yyyy-MM-dd
                    // regex; map it to undefined so the (optional) field is
                    // simply left unchanged rather than rejected.
                    setValueAs: (v) => (v === "" ? undefined : v),
                  })}
                />
                {errors.nextDueDate && (
                  <FieldError>{errors.nextDueDate.message}</FieldError>
                )}
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="recurrence"
                render={({ field }) => (
                  <Field>
                    <FieldLabel>Repeats</FieldLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RECURRENCES.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
              <Controller
                control={form.control}
                name="amountStrategy"
                render={({ field }) => (
                  <Field>
                    <FieldLabel>Amount</FieldLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {AMOUNT_STRATEGIES.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label} — {option.hint}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
              <Controller
                control={form.control}
                name="accountId"
                render={({ field }) => (
                  <Field>
                    <FieldLabel>Account</FieldLabel>
                    <Select
                      value={field.value ?? "none"}
                      onValueChange={(value) =>
                        field.onChange(value === "none" ? null : value)
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Optional" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No account</SelectItem>
                        {accounts.map((account) => (
                          <SelectItem key={account.id} value={account.id}>
                            {account.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
            </div>

            {form.watch("recurrence") !== "once" && (
              <Field data-invalid={!!errors.remainingPayments}>
                <FieldLabel htmlFor="edit-bill-times">Payments left</FieldLabel>
                <Input
                  id="edit-bill-times"
                  type="number"
                  step="1"
                  min="1"
                  inputMode="numeric"
                  placeholder="No end"
                  {...form.register("remainingPayments")}
                />
                <FieldDescription>Optional. The bill is removed after the last payment.</FieldDescription>
                {errors.remainingPayments && <FieldError>{errors.remainingPayments.message}</FieldError>}
              </Field>
            )}

            <Controller
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <CategorySelect categories={categories} value={field.value} onChange={field.onChange} />
              )}
            />

            <Field>
              <FieldLabel htmlFor="edit-bill-autopay">Auto-pay when the description contains</FieldLabel>
              <Input
                id="edit-bill-autopay"
                placeholder="e.g. OPENAI"
                autoComplete="off"
                maxLength={120}
                value={autoPayText}
                onChange={(event) => setAutoPayText(event.target.value)}
              />
              <FieldDescription>
                Optional. Saved as an automation: when a synced transaction&apos;s description contains this text (any case), the bill is marked paid with it.
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="edit-bill-notes">Notes</FieldLabel>
              <Textarea
                id="edit-bill-notes"
                rows={2}
                placeholder="Optional"
                {...form.register("notes")}
              />
            </Field>

            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Spinner />}
              Save changes
            </Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}
