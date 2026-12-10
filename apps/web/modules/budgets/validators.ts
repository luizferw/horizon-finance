import { z } from "zod";

/**
 * How the budget is paid: "cash" (a bank account) or the id of the credit card.
 * Required — the forecast dates the budget's spending by it.
 */
export const budgetPaidWithSchema = z.union([z.literal("cash"), z.string().uuid()], {
  message: "Choose how this budget is paid",
});

export const createBudgetSchema = z.object({
  name: z.string().min(1, "Name is required").max(80),
  categoryIds: z.array(z.string().uuid()).min(1, "Pick at least one category"),
  /** Planned amount per month, major units. */
  plannedAmount: z.coerce.number().positive("Plan a positive amount"),
  currencyCode: z.string().length(3).default("BRL"),
  paidWith: budgetPaidWithSchema,
});

export const updateBudgetSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  categoryIds: z.array(z.string().uuid()).min(1).optional(),
  plannedAmount: z.coerce.number().positive().optional(),
  paidWith: budgetPaidWithSchema.optional(),
});

export type CreateBudgetInput = z.infer<typeof createBudgetSchema>;
export type UpdateBudgetInput = z.infer<typeof updateBudgetSchema>;
