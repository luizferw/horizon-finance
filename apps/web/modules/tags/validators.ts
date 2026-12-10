import { z } from "zod";
import { isoDateSchema } from "@/modules/transactions/validators";

export const tagNameSchema = z
  .string()
  .trim()
  .min(1, "Name the tag")
  .max(60, "Keep it under 60 characters");

export const createTagSchema = z.object({
  name: tagNameSchema,
  color: z.string().max(40).nullish(),
});

export const updateTagSchema = z.object({
  name: tagNameSchema.optional(),
  color: z.string().max(40).nullish(),
});

/** Put tags on, or take them off, a set of transactions. */
export const tagTransactionsSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "Pick at least one transaction").max(500),
  tagIds: z.array(z.string().uuid()).min(1, "Pick at least one tag").max(20),
});

/** The window a tag total covers; both ends optional (open-ended). */
export const tagTotalsSchema = z.object({
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});

export type CreateTagInput = z.infer<typeof createTagSchema>;
export type UpdateTagInput = z.infer<typeof updateTagSchema>;
export type TagTransactionsInput = z.infer<typeof tagTransactionsSchema>;
export type TagTotalsInput = z.infer<typeof tagTotalsSchema>;
