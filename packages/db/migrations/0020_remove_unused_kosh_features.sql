-- Remove inherited Kosh features this instance does not use: CSV/OFX import,
-- tags, the in-app AI chat and its proposal/confirm flow, the confidence
-- score, India-specific UPI/UTR columns and the April financial year.
--
-- Data first. A rule action that adds a tag has nothing left to point at, and
-- 'add_tag' must be gone before the enum is rebuilt without it.
DELETE FROM "automation_rule_actions" WHERE "type" = 'add_tag';--> statement-breakpoint
-- The Indian default country left by onboarding; the instance is Brazilian.
UPDATE "user_settings" SET "country" = 'BR' WHERE "country" = 'IN';--> statement-breakpoint
-- The FK goes before its target table: DROP TABLE ... CASCADE would remove it
-- and leave this statement failing on a constraint that no longer exists.
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_import_file_id_import_files_id_fk";--> statement-breakpoint
DROP TABLE "transaction_tags" CASCADE;--> statement-breakpoint
DROP TABLE "tags" CASCADE;--> statement-breakpoint
DROP TABLE "import_rows" CASCADE;--> statement-breakpoint
DROP TABLE "import_mappings" CASCADE;--> statement-breakpoint
DROP TABLE "import_files" CASCADE;--> statement-breakpoint
DROP TABLE "confidence_snapshots" CASCADE;--> statement-breakpoint
DROP TABLE "agent_actions" CASCADE;--> statement-breakpoint
DROP TABLE "ai_messages" CASCADE;--> statement-breakpoint
DROP TABLE "ai_conversations" CASCADE;--> statement-breakpoint
ALTER TABLE "automation_rule_actions" ALTER COLUMN "type" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."rule_action_type";--> statement-breakpoint
CREATE TYPE "public"."rule_action_type" AS ENUM('set_category', 'rename_merchant', 'mark_reviewed', 'assign_budget', 'link_bill');--> statement-breakpoint
ALTER TABLE "automation_rule_actions" ALTER COLUMN "type" SET DATA TYPE "public"."rule_action_type" USING "type"::"public"."rule_action_type";--> statement-breakpoint
DROP INDEX "transactions_import_file_idx";--> statement-breakpoint
DROP INDEX "transactions_import_hash_unique";--> statement-breakpoint
ALTER TABLE "accounts" ALTER COLUMN "currency_code" SET DEFAULT 'BRL';--> statement-breakpoint
ALTER TABLE "user_settings" ALTER COLUMN "country" SET DEFAULT 'BR';--> statement-breakpoint
ALTER TABLE "user_settings" ALTER COLUMN "currency_code" SET DEFAULT 'BRL';--> statement-breakpoint
ALTER TABLE "user_settings" ALTER COLUMN "locale" SET DEFAULT 'pt-BR';--> statement-breakpoint
ALTER TABLE "balance_snapshots" DROP COLUMN "import_file_id";--> statement-breakpoint
ALTER TABLE "transactions" DROP COLUMN "upi_reference";--> statement-breakpoint
ALTER TABLE "transactions" DROP COLUMN "counterparty_upi_id";--> statement-breakpoint
ALTER TABLE "transactions" DROP COLUMN "utr_number";--> statement-breakpoint
ALTER TABLE "transactions" DROP COLUMN "import_file_id";--> statement-breakpoint
ALTER TABLE "user_settings" DROP COLUMN "financial_year_start_month";--> statement-breakpoint
DROP TYPE "public"."import_file_status";--> statement-breakpoint
DROP TYPE "public"."import_row_status";
