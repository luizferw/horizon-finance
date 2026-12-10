import { z } from "zod";

export const transactionTypeSchema = z.enum([
  "income",
  "expense",
  "transfer",
  "adjustment",
  "opening_balance",
]);

export const transactionStatusSchema = z.enum([
  "pending",
  "imported",
  "reviewed",
  "posted",
  "rejected",
]);

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use yyyy-MM-dd");

export const updateTransactionSchema = z.object({
  date: isoDateSchema.optional(),
  description: z.string().min(1).max(300).optional(),
  merchant: z.string().max(150).nullish(),
  categoryId: z.string().uuid().nullish(),
  notes: z.string().max(2000).nullish(),
  /**
   * Only the two states a person decides: keep it in the ledger or exclude it.
   * `pending` is provider state (an unsettled authorization, PRD R3) and the
   * sync owns it; `imported`/`reviewed` are legacy review states (PRD R10).
   */
  status: z.enum(["posted", "rejected"]).optional(),
});

export const listTransactionsSchema = z.object({
  q: z.string().max(200).optional(),
  accountId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  /** Only transactions with no category (ignores categoryId). */
  // Not z.coerce.boolean(): a query string "false" would coerce to true.
  uncategorized: z
    .union([z.boolean(), z.enum(["true", "false"]).transform((v) => v === "true")])
    .optional(),
  /** Only transactions carrying this tag. */
  tagId: z.string().uuid().optional(),
  status: transactionStatusSchema.optional(),
  type: transactionTypeSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  /** Major units. */
  minAmount: z.coerce.number().optional(),
  maxAmount: z.coerce.number().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

export const bulkIdsSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(500),
});

export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
export type ListTransactionsInput = z.infer<typeof listTransactionsSchema>;
