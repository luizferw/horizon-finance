CREATE TABLE "recurring_occurrence_settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"recurring_transaction_id" uuid NOT NULL,
	"occurrence_date" date NOT NULL,
	"transaction_id" uuid NOT NULL,
	"method" text NOT NULL,
	"created_at" date DEFAULT CURRENT_DATE NOT NULL,
	CONSTRAINT "recurring_settlement_method_check" CHECK ("recurring_occurrence_settlements"."method" IN ('explicit_link', 'auto'))
);
--> statement-breakpoint
ALTER TABLE "recurring_occurrence_settlements" ADD CONSTRAINT "recurring_occurrence_settlements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_occurrence_settlements" ADD CONSTRAINT "recurring_occurrence_settlements_recurring_transaction_id_recurring_transactions_id_fk" FOREIGN KEY ("recurring_transaction_id") REFERENCES "public"."recurring_transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_occurrence_settlements" ADD CONSTRAINT "recurring_occurrence_settlements_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_settlements_occurrence_unique" ON "recurring_occurrence_settlements" USING btree ("recurring_transaction_id","occurrence_date");--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_settlements_transaction_unique" ON "recurring_occurrence_settlements" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "recurring_settlements_user_idx" ON "recurring_occurrence_settlements" USING btree ("user_id");