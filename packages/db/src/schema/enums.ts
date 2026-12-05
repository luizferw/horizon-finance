import { pgEnum } from "drizzle-orm/pg-core";

export const accountTypeEnum = pgEnum("account_type", [
  "asset",
  "cash",
  "wallet",
  "credit_card",
  "liability",
  "investment",
]);

export const transactionTypeEnum = pgEnum("transaction_type", [
  "income",
  "expense",
  "transfer",
  "adjustment",
  "opening_balance",
]);

/**
 * Lifecycle of a transaction. Since PRD R10 the Open Finance sync is the only
 * writer and nothing waits for approval:
 * - posted:   final ledger entry. Every settled provider row lands here, and so
 *             does a card's PENDING charge (an expense at purchase, PRD R4).
 * - pending:  a bank authorization that has not settled yet. Out of the
 *             balance (PRD R3); the sync moves it to `posted` when it settles.
 *             Older rows may also be recurring drafts from before R10.
 * - rejected: excluded from the ledger, kept for audit/provenance. Set by a
 *             person, or by the sync on a legacy row an Open Finance row
 *             duplicates. The sync never brings a rejected row back.
 * - imported, reviewed: legacy review states from before R10. Nothing writes
 *             them any more; existing rows still count toward balances.
 */
export const transactionStatusEnum = pgEnum("transaction_status", [
  "pending",
  "imported",
  "reviewed",
  "posted",
  "rejected",
]);

export const importFileStatusEnum = pgEnum("import_file_status", [
  "uploaded",
  "mapped",
  "previewed",
  "committed",
  "failed",
]);

export const importRowStatusEnum = pgEnum("import_row_status", [
  "pending",
  "approved",
  "rejected",
  "duplicate",
  "error",
]);

export const recurrenceIntervalEnum = pgEnum("recurrence_interval", [
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
]);

/**
 * PRD §9.10, scoped down: a fixed bill projects at its typed amount with
 * high confidence; a variable one prefers the amount of the transaction that
 * last actually paid it — real history beats a manually typed guess — and
 * only falls back to the typed amount when no such history exists yet.
 */
export const amountStrategyEnum = pgEnum("amount_strategy", ["fixed", "variable"]);

export const ruleConditionFieldEnum = pgEnum("rule_condition_field", [
  "description_contains",
  "amount_equals",
  "amount_greater_than",
  "amount_less_than",
  "account_is",
  "raw_text_contains",
  "transaction_type_is",
]);

export const ruleActionTypeEnum = pgEnum("rule_action_type", [
  "set_category",
  "add_tag",
  "rename_merchant",
  "mark_reviewed",
  "assign_budget",
  "link_bill",
]);

export const ruleRunTriggerEnum = pgEnum("rule_run_trigger", [
  "manual",
  "import",
  "test",
]);
