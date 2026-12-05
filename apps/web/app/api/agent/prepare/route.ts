import { withUser, fail } from "@/modules/shared/api";
import { BRAND_SHORT } from "@/lib/brand";

/** AI writes stay disabled until proposals have a durable approval record. */
export const POST = withUser(async () =>
  fail(409, "read_only", `${BRAND_SHORT} AI is currently read-only.`),
);
