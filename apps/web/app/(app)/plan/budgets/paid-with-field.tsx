"use client";

import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { chipClass } from "@/components/horizon/kit";

export interface PaymentCardOption {
  id: string;
  name: string;
}

/**
 * How a budget is paid: cash or one of the active cards. Required — the
 * forecast takes the budget out of cash on the day (cash) or on the card's
 * statement due date, and never guesses it from history.
 */
export function PaidWithField({
  value,
  onChange,
  cards,
  error,
}: {
  value: string | undefined;
  onChange: (value: string) => void;
  cards: PaymentCardOption[];
  error?: string;
}) {
  const options = [{ id: "cash", name: "Cash" }, ...cards];
  return (
    <Field data-invalid={!!error}>
      <FieldLabel>Paid with</FieldLabel>
      <div role="radiogroup" aria-label="Paid with" className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={value === option.id}
            onClick={() => onChange(option.id)}
            className={chipClass(value === option.id)}
          >
            {option.name}
          </button>
        ))}
      </div>
      <FieldDescription>
        Cash leaves your balance as you spend; a card leaves it on that card&apos;s statement due date.
      </FieldDescription>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
