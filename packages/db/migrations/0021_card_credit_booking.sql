ALTER TABLE "open_finance_card_payments" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "open_finance_card_payments" ADD COLUMN "booked_transaction_id" uuid;--> statement-breakpoint
ALTER TABLE "open_finance_card_payments" ADD CONSTRAINT "open_finance_card_payments_booked_transaction_id_transactions_id_fk" FOREIGN KEY ("booked_transaction_id") REFERENCES "public"."transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- The sync now mirrors Pluggy's whole window and anchors each opening balance
-- once instead of re-solving it every run. Clearing the marker makes the next
-- sync anchor once more, on the corrected ledger.
UPDATE "open_finance_account_links" SET "opening_balance_derived_at" = NULL WHERE "link_mode" = 'auto_created';
