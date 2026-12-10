ALTER TABLE "budgets" ADD COLUMN "paid_with" text DEFAULT 'cash' NOT NULL;--> statement-breakpoint
ALTER TABLE "budgets" ADD COLUMN "payment_card_id" uuid;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_payment_card_id_credit_cards_id_fk" FOREIGN KEY ("payment_card_id") REFERENCES "public"."credit_cards"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Existing budgets start with the way their categories were mostly paid over
-- the last three months (the rule the forecast used until now): the active
-- card that carried the most, or cash when a bank account did or nothing was
-- spent. From here on the user picks it; nothing infers it again.
UPDATE "budgets" b
SET "paid_with" = 'card', "payment_card_id" = top."card_id"
FROM (
  SELECT DISTINCT ON (route."budget_id") route."budget_id", route."card_id"
  FROM (
    SELECT bc."budget_id", cc."id" AS "card_id", sum(-t."amount_minor") AS "total"
    FROM "budget_categories" bc
    JOIN "budgets" bb ON bb."id" = bc."budget_id"
    JOIN "transactions" t ON t."category_id" = bc."category_id" AND t."user_id" = bb."user_id"
    LEFT JOIN "credit_cards" cc ON cc."account_id" = t."account_id" AND cc."active"
    WHERE t."type" = 'expense' AND t."amount_minor" < 0 AND t."deleted_at" IS NULL
      AND t."date" >= (date_trunc('month', CURRENT_DATE) - interval '3 months')::date
      AND t."date" < date_trunc('month', CURRENT_DATE)::date
    GROUP BY bc."budget_id", cc."id"
  ) route
  ORDER BY route."budget_id", route."total" DESC, route."card_id" NULLS FIRST
) top
WHERE top."budget_id" = b."id" AND top."card_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "budgets" ALTER COLUMN "paid_with" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_paid_with_check" CHECK (("budgets"."paid_with" = 'cash' AND "budgets"."payment_card_id" IS NULL) OR ("budgets"."paid_with" = 'card' AND "budgets"."payment_card_id" IS NOT NULL));
