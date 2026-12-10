"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { UnfoldMoreIcon } from "@hugeicons/core-free-icons";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  selectTriggerClassName,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** What a category field needs to show an option. */
export interface CategorySelectOption {
  id: string;
  name: string;
}

const NONE = "none";

/**
 * The category field every form uses — the one the Bills screen set: a label,
 * a full-width select listing categories by name, and "No category" first when
 * the category is optional. Value is a category id, or null for none.
 */
export function CategorySelect({
  categories,
  value,
  onChange,
  label = "Category",
  optional = true,
  placeholder,
  description,
  error,
}: {
  categories: CategorySelectOption[];
  value: string | null | undefined;
  onChange: (categoryId: string | null) => void;
  label?: string;
  /** Offer "No category". When false the field needs a pick. */
  optional?: boolean;
  placeholder?: string;
  description?: string;
  error?: string;
}) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel>{label}</FieldLabel>
      <Select
        value={value ?? (optional ? NONE : "")}
        onValueChange={(next) => onChange(next === NONE ? null : next)}
      >
        <SelectTrigger className="w-full" aria-invalid={!!error}>
          <SelectValue placeholder={placeholder ?? (optional ? "Optional" : "Pick category")} />
        </SelectTrigger>
        {/* Opens under the field at a fixed height, like the multi-category list, instead of covering the screen. */}
        <SelectContent position="popper" align="start" className="max-h-72 w-(--radix-select-trigger-width)">
          {optional && <SelectItem value={NONE}>No category</SelectItem>}
          {categories.map((category) => (
            <SelectItem key={category.id} value={category.id}>
              {category.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description && <FieldDescription>{description}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}

/**
 * The same field for picking several categories (a budget's): the same label
 * and trigger, the list ticking each chosen one and staying open while you
 * pick. The trigger names the choice, or how many when they do not fit.
 */
export function CategoryMultiSelect({
  categories,
  value,
  onChange,
  label = "Categories",
  placeholder = "Pick categories",
  description,
  error,
}: {
  categories: CategorySelectOption[];
  value: string[];
  onChange: (categoryIds: string[]) => void;
  label?: string;
  placeholder?: string;
  description?: string;
  error?: string;
}) {
  const chosen = categories.filter((category) => value.includes(category.id));
  const summary =
    chosen.length === 0
      ? null
      : chosen.length <= 2
        ? chosen.map((category) => category.name).join(", ")
        : `${chosen[0]!.name} and ${chosen.length - 1} more`;

  return (
    <Field data-invalid={!!error}>
      <FieldLabel>{label}</FieldLabel>
      <DropdownMenu>
        <DropdownMenuTrigger
          data-size="default"
          data-placeholder={summary ? undefined : ""}
          aria-invalid={!!error}
          className={cn(selectTriggerClassName, "w-full")}
        >
          <span data-slot="select-value">{summary ?? placeholder}</span>
          <HugeiconsIcon icon={UnfoldMoreIcon} strokeWidth={2} className="pointer-events-none size-3.5 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 w-(--radix-dropdown-menu-trigger-width) overflow-y-auto">
          {categories.map((category) => {
            const checked = value.includes(category.id);
            return (
              <DropdownMenuCheckboxItem
                key={category.id}
                checked={checked}
                // Keep the list open: a budget usually takes several.
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={(next) =>
                  onChange(next ? [...value, category.id] : value.filter((id) => id !== category.id))
                }
              >
                {category.name}
              </DropdownMenuCheckboxItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      {description && <FieldDescription>{description}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
