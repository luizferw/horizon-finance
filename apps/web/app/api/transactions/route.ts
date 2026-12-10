import { withUser, ok, parseQuery } from "@/modules/shared/api";
import { listTransactions, sumTransactions } from "@/modules/transactions/queries";
import { listTransactionsSchema } from "@/modules/transactions/validators";

export const GET = withUser(async (req, { user }) => {
  const input = parseQuery(req, listTransactionsSchema);
  // A search or a tag filter also reports what its matches add up to, per
  // currency, from the database — the screen formats it and never sums rows
  // itself (PRD R6).
  if (input.q || input.tagId) {
    const [list, sums] = await Promise.all([
      listTransactions(user.id, input),
      // Paging is ignored: the sum covers every match, not one page.
      sumTransactions(user.id, input),
    ]);
    return ok({ ...list, sums });
  }
  return ok(await listTransactions(user.id, input));
});
