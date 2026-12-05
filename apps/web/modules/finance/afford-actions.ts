"use server";

import { z } from "zod";
import { majorToMinor, todayIso } from "@kosh/domain";
import type { RejectionCode } from "@hermes-finance/planning";
import { requireUser } from "@/lib/session";
import { getUserSettings } from "@/modules/settings/queries";
import { listCreditCards } from "./queries";
import { createPurchaseItemCore, createPurchasePlanCore } from "./mutations";
import { compareUserPaymentOptions, toEnginePaymentOption, type PurchaseOptionInput } from "./simulation";
import { revalidatePath } from "next/cache";

/**
 * The "Can I afford?" sheet's adapter. It only shapes the question for the
 * engine and hands back what the engine decided — feasibility, ranking, the
 * trough, the reasons — with nothing computed here (PRD R6, §22).
 */

const affordSchema = z.object({
  name: z.string().trim().max(120).default(""),
  /** Cash price in major units, as typed. */
  amount: z.coerce.number().positive("Enter a price"),
  /** The card to put instalments on; null pays everything now by Pix. */
  cardId: z.string().uuid().nullable(),
  /** Instalment counts to compare. 1 is always "Pix today". */
  counts: z.array(z.coerce.number().int().min(1).max(24)).min(1).max(6),
});

export type AffordInput = z.input<typeof affordSchema>;

export interface AffordOptionView {
  id: string;
  installments: number;
  method: "pix" | "credit_card";
  cardName: string | null;
  /** The first settlement the engine scheduled, and its amount. */
  firstSettlementDate: string | null;
  firstSettlementMinor: number;
  totalCostMinor: number;
  minimumBalanceMinor: number;
  minimumBalanceDate: string;
  safeToSpendAfterMinor: number;
  feasible: boolean;
  rejections: RejectionCode[];
  reasons: string[];
}

export interface AffordResult {
  status: "OK" | "NO_FEASIBLE_OPTION" | "INSUFFICIENT_DATA";
  recommendedOptionId?: string;
  leastBadOptionId?: string;
  blockers: string[];
  /** In the engine's ranking order. */
  options: AffordOptionView[];
  amountMinor: number;
  currencyCode: string;
}

function optionsFor(input: z.output<typeof affordSchema>, amountMinor: number): PurchaseOptionInput[] {
  const counts = [...new Set(input.counts)].sort((a, b) => a - b);
  const options: PurchaseOptionInput[] = [];
  for (const count of counts) {
    if (count === 1 || !input.cardId) {
      if (!options.some((o) => o.method === "pix")) {
        options.push({ id: "pix-1", method: "pix", amountMinor, installments: 1 });
      }
      continue;
    }
    options.push({ id: `card-${count}`, method: "credit_card", cardId: input.cardId, amountMinor, installments: count });
  }
  return options;
}

export async function checkAffordability(raw: AffordInput): Promise<AffordResult> {
  const user = await requireUser();
  const input = affordSchema.parse(raw);
  const settings = await getUserSettings(user.id);
  const currencyCode = settings.currencyCode;
  const amountMinor = majorToMinor(input.amount, currencyCode);

  const cards = await listCreditCards(user.id);
  if (input.cardId && !cards.some((card) => card.id === input.cardId)) {
    throw new Error("That card was not found.");
  }
  const cardName = input.cardId ? (cards.find((card) => card.id === input.cardId)?.name ?? null) : null;

  const options = optionsFor(input, amountMinor);
  const [comparison, engineOptions] = await Promise.all([
    compareUserPaymentOptions(user.id, options),
    // The settlement schedule the engine builds for each option, read back so
    // the sheet can say "first instalment on …" without splitting the price.
    Promise.all(options.map((option) => toEnginePaymentOption(user.id, option))),
  ]);
  const scheduleById = new Map(engineOptions.map((option) => [option.id, option.cashEvents]));
  const byId = new Map(comparison.options.map((option) => [option.id, option]));
  const ordered = comparison.ranking.length
    ? comparison.ranking.map((entry) => byId.get(entry.optionId)).filter((o) => o !== undefined)
    : comparison.options;

  return {
    status: comparison.status,
    recommendedOptionId: comparison.recommendedOptionId,
    leastBadOptionId: comparison.leastBadOptionId,
    blockers: comparison.blockers,
    amountMinor,
    currencyCode,
    options: ordered.map((option) => {
      const schedule = scheduleById.get(option.id) ?? [];
      const source = options.find((o) => o.id === option.id)!;
      return {
        id: option.id,
        installments: option.installments,
        method: source.method === "pix" ? "pix" : "credit_card",
        cardName: source.method === "credit_card" ? cardName : null,
        firstSettlementDate: schedule[0]?.expectedAt ?? null,
        firstSettlementMinor: schedule[0] ? -schedule[0].amountMinor : 0,
        totalCostMinor: option.totalCostMinor,
        minimumBalanceMinor: option.minimumBalanceMinor,
        minimumBalanceDate: option.minimumBalanceDate,
        safeToSpendAfterMinor: option.safeToSpendAfterMinor,
        feasible: option.feasible,
        rejections: option.rejections,
        reasons: option.reasons,
      };
    }),
  };
}

const saveSchema = z.object({
  name: z.string().trim().min(1, "Name the purchase").max(120),
  amount: z.coerce.number().positive(),
  cardId: z.string().uuid().nullable(),
  installments: z.coerce.number().int().min(1).max(24),
});

/** Keeps the answer as a purchase plan with one item, through the existing plan mutations. */
export async function saveAffordAsPlan(raw: z.input<typeof saveSchema>): Promise<{ planId: string }> {
  const user = await requireUser();
  const input = saveSchema.parse(raw);
  const settings = await getUserSettings(user.id);
  let accountId: string | null = null;
  if (input.cardId && input.installments > 1) {
    const card = (await listCreditCards(user.id)).find((item) => item.id === input.cardId);
    if (!card) throw new Error("That card was not found.");
    accountId = card.accountId;
  }
  const plan = await createPurchasePlanCore(user.id, {
    name: input.name,
    currencyCode: settings.currencyCode,
    status: "active",
  });
  await createPurchaseItemCore(user.id, {
    purchasePlanId: plan.id,
    name: input.name,
    amount: input.amount,
    purchaseDate: todayIso(),
    accountId,
    installments: accountId ? input.installments : 1,
  });
  revalidatePath("/plan/purchases");
  return { planId: plan.id };
}
