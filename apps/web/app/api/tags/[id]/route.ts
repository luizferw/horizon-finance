import { withUser, ok, parseBody } from "@/modules/shared/api";
import { deleteTag, updateTag } from "@/modules/tags/mutations";
import { updateTagSchema } from "@/modules/tags/validators";

export const PATCH = withUser(async (req, { params }) => {
  const input = await parseBody(req, updateTagSchema);
  return ok(await updateTag(params.id!, input));
});

export const DELETE = withUser(async (_req, { params }) => {
  return ok(await deleteTag(params.id!));
});
