ALTER TYPE "public"."recurrence_interval" ADD VALUE 'once';--> statement-breakpoint
ALTER TABLE "bills" ADD COLUMN "completed_at" date;
