import { z } from "zod";
import { withUser, ok, parseBody } from "@/modules/shared/api";
import {
  bulkCategorize,
  rejectTransactions,
  restoreTransactions,
} from "@/modules/transactions/mutations";
import { addTags, removeTags } from "@/modules/tags/mutations";

const bulkActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reject"), ids: z.array(z.string().uuid()).min(1) }),
  z.object({ action: z.literal("restore"), ids: z.array(z.string().uuid()).min(1) }),
  z.object({
    action: z.literal("categorize"),
    ids: z.array(z.string().uuid()).min(1),
    categoryId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("tag"),
    ids: z.array(z.string().uuid()).min(1),
    tagIds: z.array(z.string().uuid()).min(1),
  }),
  z.object({
    action: z.literal("untag"),
    ids: z.array(z.string().uuid()).min(1),
    tagIds: z.array(z.string().uuid()).min(1),
  }),
]);

export const POST = withUser(async (req) => {
  const input = await parseBody(req, bulkActionSchema);
  switch (input.action) {
    case "reject":
      return ok(await rejectTransactions({ ids: input.ids }));
    case "restore":
      return ok(await restoreTransactions({ ids: input.ids }));
    case "categorize":
      return ok(
        await bulkCategorize({ ids: input.ids, categoryId: input.categoryId }),
      );
    case "tag":
      return ok(await addTags({ ids: input.ids, tagIds: input.tagIds }));
    case "untag":
      return ok(await removeTags({ ids: input.ids, tagIds: input.tagIds }));
  }
});
