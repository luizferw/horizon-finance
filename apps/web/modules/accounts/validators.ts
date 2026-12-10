import { z } from "zod";

export const accountTypeSchema = z.enum([
  "asset",
  "cash",
  "wallet",
  "credit_card",
  "liability",
  "investment",
]);

export const createAccountSchema = z.object({
  name: z.string().min(1, "Name is required").max(120),
  type: accountTypeSchema,
  currencyCode: z
    .string()
    .length(3)
    .transform((s) => s.toUpperCase())
    .default("BRL"),
  institution: z.string().max(120).optional(),
  accountNumberMask: z.string().max(20).optional(),
  /** Major units in the form; converted to minor units in the mutation. */
  openingBalance: z.coerce.number().default(0),
  openingBalanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limit: z.coerce.number().optional(),
  includeInNetWorth: z.boolean().default(true),
  notes: z.string().max(2000).optional(),
});

// Spelled out rather than `createAccountSchema.partial()`: zod keeps a field's
// default under `.partial()`, so an update that omitted `includeInNetWorth`
// silently switched it back on, and one without `currencyCode` converted the
// limit in the BRL default instead of the account's currency.
export const updateAccountSchema = z.object({
  name: z.string().min(1, "Name is required").max(120).optional(),
  type: accountTypeSchema.optional(),
  currencyCode: z
    .string()
    .length(3)
    .transform((s) => s.toUpperCase())
    .optional(),
  institution: z.string().max(120).optional(),
  accountNumberMask: z.string().max(20).optional(),
  openingBalance: z.coerce.number().optional(),
  openingBalanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limit: z.coerce.number().optional(),
  includeInNetWorth: z.boolean().optional(),
  /** Savings: money set aside, out of the spendable position and the forecast. */
  isSavings: z.boolean().optional(),
  notes: z.string().max(2000).optional(),
  isArchived: z.boolean().optional(),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
