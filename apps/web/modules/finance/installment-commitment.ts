import "server-only";
import { addMonthsClamped, daysBetween, monthRange, todayIso } from "@horizon/domain";
import { installmentCommitment, type InstallmentCommitment } from "@horizon/planning";
import { getUserSettings } from "@/modules/settings/queries";
import { incomeByMonth } from "./decision-cost";
import { buildUserForecastDetailed, listOpenInstallmentPlans } from "./queries";

export const COMMITMENT_MONTHS = 12;

/**
 * The card instalments already committed over the next `months` months (the
 * current one included): per month the total, its share of income, and the
 * month the commitment falls most, with the plans that end just before it.
 * Parcels in the default currency only; income on the same basis as a
 * purchase's decision cost (`incomeByMonth`), from a forecast long enough to
 * cover the whole window.
 */
export async function getInstallmentCommitment(
  userId: string,
  months = COMMITMENT_MONTHS,
): Promise<InstallmentCommitment & { currencyCode: string }> {
  const today = todayIso();
  const monthList = Array.from({ length: months }, (_, i) => addMonthsClamped(`${today.slice(0, 7)}-01`, i).slice(0, 7));
  const horizonDays = daysBetween(today, monthRange(`${monthList.at(-1)}-01`).end);
  const [{ currencyCode }, plans, detailed] = await Promise.all([
    getUserSettings(userId),
    listOpenInstallmentPlans(userId),
    // Only the inflows are read, so the variable-spending estimate is irrelevant.
    buildUserForecastDetailed(userId, horizonDays, { variableSpending: "none" }),
  ]);
  const income = await incomeByMonth(userId, detailed.forecast);
  const result = installmentCommitment({
    months: monthList,
    parcels: plans
      .filter((plan) => plan.currencyCode === currencyCode)
      .flatMap((plan) =>
        plan.remainingParcels.map((parcel) => ({
          planId: plan.id,
          label: plan.merchant ?? plan.description,
          month: parcel.expectedAt.slice(0, 7),
          amountMinor: parcel.amountMinor,
        })),
      ),
    incomeByMonthMinor: income.byMonth,
    incomeBasis: income.basis,
  });
  return { ...result, currencyCode };
}
