import { z } from "zod";

/** `once`: a one-off payment due on `nextDueDate`, completed when it is paid. */
export const recurrenceSchema = z.enum(["weekly", "monthly", "quarterly", "yearly", "once"]);
export const amountStrategySchema = z.enum(["fixed", "variable"]);
/** `payable`: money out (rent). `receivable`: money in (a salary, a freelance invoice). */
export const billDirectionSchema = z.enum(["payable", "receivable"]);

export const createBillSchema = z.object({
  name: z.string().min(1, "Name is required").max(120),
  direction: billDirectionSchema.default("payable"),
  /** Major units. */
  expectedAmount: z.coerce.number().positive("Amount must be positive"),
  currencyCode: z.string().length(3).default("BRL"),
  recurrence: recurrenceSchema.default("monthly"),
  /**
   * A fixed bill always projects at `expectedAmount`. A variable one prefers
   * the sum of the transactions linked as its latest payment, falling back
   * to `expectedAmount` only until that history exists.
   */
  amountStrategy: amountStrategySchema.default("fixed"),
  nextDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use yyyy-MM-dd"),
  /**
   * How many payments are left, `nextDueDate`'s included; the bill is done
   * after the last. Empty: no end. Ignored for `once`.
   */
  remainingPayments: z.preprocess(
    (value) => (value === "" ? null : value),
    z.coerce.number().int("Use a whole number").min(1, "At least 1").max(600, "At most 600").nullable().optional(),
  ),
  accountId: z.string().uuid().nullish(),
  categoryId: z.string().uuid().nullish(),
  notes: z.string().max(2000).optional(),
});

/**
 * An update changes only what it is given. The fields with a default on create
 * are restated without it: `partial()` keeps the default, so pausing a bill
 * would also reset it to a monthly BRL payable.
 */
export const updateBillSchema = createBillSchema.partial().extend({
  direction: billDirectionSchema.optional(),
  currencyCode: z.string().length(3).optional(),
  recurrence: recurrenceSchema.optional(),
  amountStrategy: amountStrategySchema.optional(),
  isActive: z.coerce.boolean().optional(),
});

/**
 * Marking a bill paid points at the ledger rows that paid it — one or more,
 * since a bill can be settled in parts. It never records a payment of its own:
 * only the Open Finance sync creates transactions (PRD R10), so a bill whose
 * payment hasn't arrived from the bank stays open until it does.
 */
export const markBillPaidFields = {
  transactionIds: z
    .array(z.string().uuid())
    .min(1, "Pick the transaction(s) that paid this bill")
    .max(20, "At most 20 transactions per payment")
    .transform((ids) => [...new Set(ids)]),
};

/** Used by the "mark paid" dialog, which supplies `billId` separately. */
export const markBillPaidFormSchema = z.object(markBillPaidFields);

export const markBillPaidSchema = z.object({ billId: z.string().uuid(), ...markBillPaidFields });

export type CreateBillInput = z.infer<typeof createBillSchema>;
export type UpdateBillInput = z.infer<typeof updateBillSchema>;
export type MarkBillPaidInput = z.infer<typeof markBillPaidSchema>;
export type MarkBillPaidFormInput = z.infer<typeof markBillPaidFormSchema>;
