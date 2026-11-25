import { ApiError } from "./api";

/**
 * PRD R10: Open Finance is the only source of transactions. The Pluggy sync
 * (`modules/open-finance/sync.ts`) is the one writer of `transactions` rows;
 * everything typed, imported or drafted elsewhere is a projection and lives in
 * its own entity (bills, recurring rules, purchase plans), never in the ledger.
 *
 * The paths that used to insert a transaction and still exist as Kosh code —
 * manual entry and CSV import — call this first, so the rule
 * holds for the screens, the REST routes and the MCP alike. 409 rather than 403:
 * the caller is allowed, the operation simply no longer exists.
 *
 * Typed `void`, not `never`, on purpose: the guarded Kosh code below each call
 * stays as it is (keeping upstream merges small), and `never` would make the
 * compiler narrow everything after the call to `never`.
 */
export function rejectNonOpenFinanceTransaction(what: string): void {
  throw new ApiError(
    409,
    "open_finance_only",
    `${what} is disabled: transactions only come from the Open Finance sync. ` +
      "Record what you expect as a bill, recurring rule or purchase plan instead, " +
      "and link the bank row once it arrives.",
  );
}
