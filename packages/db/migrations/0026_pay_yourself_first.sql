ALTER TABLE "accounts" ADD COLUMN "is_savings" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "savings_goals" ADD COLUMN "monthly_contribution_minor" bigint;--> statement-breakpoint
ALTER TABLE "savings_goals" ADD COLUMN "contribution_day" smallint;--> statement-breakpoint
ALTER TABLE "savings_goals" ADD COLUMN "contribution_start_date" date;--> statement-breakpoint
ALTER TABLE "savings_goals" ADD CONSTRAINT "savings_goals_contribution_check" CHECK (("savings_goals"."monthly_contribution_minor" IS NULL AND "savings_goals"."contribution_day" IS NULL AND "savings_goals"."contribution_start_date" IS NULL)
        OR ("savings_goals"."monthly_contribution_minor" > 0 AND "savings_goals"."contribution_day" BETWEEN 1 AND 31 AND "savings_goals"."contribution_start_date" IS NOT NULL));