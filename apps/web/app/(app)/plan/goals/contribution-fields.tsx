"use client";

import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** An empty input means "no contribution", not zero. */
const emptyAsNull = (value: unknown) => (value === "" || value === null || value === undefined ? null : Number(value));

/**
 * "Pay yourself first": the monthly amount and the day it leaves spendable
 * money. The forecast holds it from that day until it reaches the account.
 */
export function ContributionFields({
  idPrefix,
  register,
  errors,
}: {
  idPrefix: string;
  // The two forms differ only in fields this component does not touch.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  register: UseFormRegister<any>;
  errors: FieldErrors<{ monthlyContribution?: unknown; contributionDay?: unknown }>;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={!!errors.monthlyContribution}>
          <FieldLabel htmlFor={`${idPrefix}-monthly`}>Save every month</FieldLabel>
          <Input
            id={`${idPrefix}-monthly`}
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            placeholder="Optional"
            {...register("monthlyContribution", { setValueAs: emptyAsNull })}
          />
          {errors.monthlyContribution && <FieldError>{errors.monthlyContribution.message}</FieldError>}
        </Field>
        <Field data-invalid={!!errors.contributionDay}>
          <FieldLabel htmlFor={`${idPrefix}-day`}>On day</FieldLabel>
          <Input
            id={`${idPrefix}-day`}
            type="number"
            step="1"
            min="1"
            max="31"
            inputMode="numeric"
            placeholder="e.g. 5"
            {...register("contributionDay", { setValueAs: emptyAsNull })}
          />
          {errors.contributionDay && <FieldError>{errors.contributionDay.message}</FieldError>}
        </Field>
      </div>
      <FieldDescription>
        Pay yourself first: from that day the forecast and safe to spend hold the amount aside until it reaches the
        linked account, which becomes a savings account (out of spendable money, still in net worth). Leave both empty
        for no monthly saving.
      </FieldDescription>
    </div>
  );
}
