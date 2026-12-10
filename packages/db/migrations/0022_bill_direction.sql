ALTER TABLE "bills" ADD COLUMN "direction" text DEFAULT 'payable' NOT NULL;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_direction_check" CHECK ("bills"."direction" IN ('payable', 'receivable'));--> statement-breakpoint
-- Recurring income and expenses become bills: a bill can now be money in as
-- well as money out, and Plan shows them in one place. Transfers between own
-- accounts stay recurring rules (they net to zero and need two accounts).
INSERT INTO "bills" ("user_id", "name", "expected_amount_minor", "currency_code", "recurrence", "amount_strategy", "due_day", "next_due_date", "account_id", "category_id", "is_active", "last_paid_date", "last_paid_transaction_id", "direction")
SELECT r."user_id", r."name", abs(r."amount_minor"), r."currency_code", r."interval", 'fixed',
  extract(day from r."next_run_date")::smallint, r."next_run_date", r."account_id", r."category_id", r."is_active",
  r."last_run_date",
  (SELECT s."transaction_id" FROM "recurring_occurrence_settlements" s WHERE s."recurring_transaction_id" = r."id" ORDER BY s."occurrence_date" DESC LIMIT 1),
  CASE WHEN r."type" = 'income' THEN 'receivable' ELSE 'payable' END
FROM "recurring_transactions" r
WHERE r."type" IN ('income', 'expense');
--> statement-breakpoint
DELETE FROM "projected_events" WHERE "source_type" = 'recurring_rule' AND "source_id" IN (SELECT "id"::text FROM "recurring_transactions" WHERE "type" IN ('income', 'expense'));
--> statement-breakpoint
-- The recurring job's pending drafts (from before PRD R10) were projections, not bank rows.
DELETE FROM "transactions" WHERE "status" = 'pending' AND "external_id" IS NULL AND "recurring_transaction_id" IN (SELECT "id" FROM "recurring_transactions" WHERE "type" IN ('income', 'expense'));
--> statement-breakpoint
DELETE FROM "recurring_transactions" WHERE "type" IN ('income', 'expense');
