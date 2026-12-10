import "server-only";
import { monthRange, todayIso } from "@horizon/domain";
import type { Forecast } from "@horizon/forecast";
import { decisionCost, type DecisionCost, type IncomeBasis } from "@horizon/planning";
import { listGoals } from "@/modules/goals/queries";
import { loadSavingsPlans } from "@/modules/goals/savings";
import { getMonthlyFlows, getMonthSummaryFor } from "@/modules/reports/queries";
import { getUserSettings } from "@/modules/settings/queries";

/** Complete months averaged when no income is projected. */
const HISTORY_MONTHS = 6;

/**
 * Income per `YYYY-MM` for reading a purchase against, and where it came from.
 *
 * Projected: the forecast's inflows (bills to receive, recurring income),
 * month by month. A month counts only when the horizon covers all of it; the
 * current one adds the income already received this month, since the
 * forecast starts today. Without any projected inflow, the average monthly
 * income of the last complete months stands in for every month (history).
 */
export async function incomeByMonth(
  userId: string,
  forecast: Forecast,
): Promise<{ basis: IncomeBasis; byMonth: Record<string, number> }> {
  const asOf = forecast.asOf;
  const currentMonth = asOf.slice(0, 7);
  const inflows = forecast.events.filter((event) => event.amountMinor > 0);

  if (inflows.length > 0) {
    const byMonth: Record<string, number> = {};
    for (const event of inflows) {
      const month = event.expectedAt.slice(0, 7);
      if (monthRange(event.expectedAt).end > forecast.horizonEnd) continue;
      byMonth[month] = (byMonth[month] ?? 0) + event.amountMinor;
    }
    if (monthRange(asOf).end <= forecast.horizonEnd) {
      const received = (await getMonthSummaryFor(userId, asOf)).incomeMinor;
      byMonth[currentMonth] = (byMonth[currentMonth] ?? 0) + received;
    }
    return { basis: "projected", byMonth };
  }

  const flows = (await getMonthlyFlows(userId, HISTORY_MONTHS + 1)).filter((flow) => flow.month < currentMonth);
  const average = flows.length ? Math.round(flows.reduce((sum, f) => sum + f.incomeMinor, 0) / flows.length) : 0;
  if (average <= 0) return { basis: "none", byMonth: {} };
  // Every month the forecast could ask about, up to the horizon's last month.
  const byMonth: Record<string, number> = {};
  for (let month = currentMonth; month <= forecast.horizonEnd.slice(0, 7); ) {
    byMonth[month] = average;
    const [y, m] = month.split("-").map(Number);
    month = m === 12 ? `${y! + 1}-01` : `${y}-${String(m! + 1).padStart(2, "0")}`;
  }
  return { basis: "history", byMonth };
}

/**
 * The cost of a decision for one simulated purchase or plan: the share of
 * income per month and the delay to each goal with a monthly contribution.
 * `forecast` is the baseline the simulation ran on, so income and outflows
 * come from one snapshot.
 */
export async function loadDecisionCost(
  userId: string,
  forecast: Forecast,
  monthlyOutflowMinor: Record<string, number>,
  totalCostMinor: number,
): Promise<DecisionCost> {
  const [income, goals, settings] = await Promise.all([
    incomeByMonth(userId, forecast),
    listGoals(userId),
    getUserSettings(userId),
  ]);
  const today = todayIso();
  const plans = await loadSavingsPlans(userId, today, today, settings.currencyCode);
  const goalById = new Map(goals.map((goal) => [goal.id, goal]));
  return decisionCost({
    monthlyOutflowMinor,
    incomeByMonthMinor: income.byMonth,
    incomeBasis: income.basis,
    totalCostMinor,
    goals: plans
      .filter((plan) => plan.blocker === null)
      .map((plan) => {
        const goal = goalById.get(plan.goalId)!;
        return {
          id: plan.goalId,
          label: plan.goalName,
          monthlyContributionMinor: plan.monthlyContributionMinor,
          remainingMinor: Math.max(0, goal.targetAmountMinor - goal.currentAmountMinor),
        };
      }),
  });
}
