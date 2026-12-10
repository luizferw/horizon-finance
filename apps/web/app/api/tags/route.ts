import { withUser, ok, parseBody } from "@/modules/shared/api";
import { listTags } from "@/modules/tags/queries";
import { createTag } from "@/modules/tags/mutations";
import { createTagSchema } from "@/modules/tags/validators";

export const GET = withUser(async (_req, { user }) => {
  return ok(await listTags(user.id));
});

export const POST = withUser(async (req) => {
  const input = await parseBody(req, createTagSchema);
  return ok(await createTag(input), { status: 201 });
});
