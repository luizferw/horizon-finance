"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { todayIso } from "@horizon/domain";
import { createBill } from "@/modules/bills/mutations";
import { setBillAutoPay } from "@/modules/bills/autopay";
import { createBillSchema } from "@/modules/bills/validators";
import type { CategoryOption } from "@/components/transactions/category-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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

export function NewBillDialog({
  accounts,
  categories,
  defaultCurrency,
}: {
  accounts: Array<{ id: string; name: string }>;
  categories: CategoryOption[];
  defaultCurrency: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [autoPayText, setAutoPayText] = React.useState("");
  const form = useForm({
    resolver: zodResolver(createBillSchema),
    defaultValues: {
      name: "",
      direction: "payable",
      expectedAmount: undefined as unknown as number,
      currencyCode: defaultCurrency,
      recurrence: "monthly",
      amountStrategy: "fixed",
      remainingPayments: null,
      nextDueDate: todayIso(),
      accountId: null,
      categoryId: null,
      notes: "",
    },
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const bill = await createBill(values);
      const { settled } = autoPayText.trim()
        ? await setBillAutoPay(bill.id, autoPayText)
        : { settled: 0 };
      toast.success(settled > 0 ? `${values.name} added and marked paid` : `${values.name} added`);
      form.reset();
      setAutoPayText("");
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create bill");
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <HugeiconsIcon icon={PlusSignIcon} />
          New bill
        </Button>
      </DialogTrigger>
      <DialogContent className="lg:max-w-lg">
        <DialogHeader>
          <DialogTitle>New bill</DialogTitle>
          <DialogDescription>
            Add a due date and expected amount for a repeating payment.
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
              <FieldLabel htmlFor="bill-name">Name</FieldLabel>
              <Input
                id="bill-name"
                placeholder="e.g. Electricity"
                {...form.register("name")}
              />
              {errors.name && <FieldError>{errors.name.message}</FieldError>}
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.expectedAmount}>
                <FieldLabel htmlFor="bill-amount">Expected amount</FieldLabel>
                <Input
                  id="bill-amount"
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
                <FieldLabel htmlFor="bill-date">Next due date</FieldLabel>
                <Input
                  id="bill-date"
                  type="date"
                  {...form.register("nextDueDate")}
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
                <FieldLabel htmlFor="bill-times">How many times</FieldLabel>
                <Input
                  id="bill-times"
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
              <FieldLabel htmlFor="bill-autopay">Auto-pay when the description contains</FieldLabel>
              <Input
                id="bill-autopay"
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
              <FieldLabel htmlFor="bill-notes">Notes</FieldLabel>
              <Textarea
                id="bill-notes"
                rows={2}
                placeholder="Optional"
                {...form.register("notes")}
              />
            </Field>

            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Spinner />}
              Create bill
            </Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}
