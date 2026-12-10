import { assertMinorUnits } from "@horizon/forecast";

/**
 * What a purchase costs beyond "does it fit": how much of each month's income
 * it takes, and how much later it makes a savings goal. Pure arithmetic on
 * figures the forecast and the simulation already produced (PRD R6) — the
 * screens and the MCP read these numbers, they never compute them.
 */

/**
 * Where the monthly income figures came from.
 * - `projected`: the income the forecast projects (bills to receive,
 *   recurring income) per month;
 * - `history`: no income is projected, so the average monthly income of the
 *   last complete months stands in for every month;
 * - `none`: neither exists; no share can be computed.
 */
export type IncomeBasis = "projected" | "history" | "none";

export interface DecisionCostGoal {
  id: string;
  label: string;
  /** What the goal puts aside each month (positive). */
  monthlyContributionMinor: number;
  /** What is still missing to the target (0 when reached). */
  remainingMinor: number;
}

export interface DecisionCostInput {
  /** The purchase's cash outflow per `YYYY-MM` (positive), as the simulation reports it. */
  monthlyOutflowMinor: Record<string, number>;
  /** Income per `YYYY-MM`. A month absent here has no known income. */
  incomeByMonthMinor: Record<string, number>;
  incomeBasis: IncomeBasis;
  /** Everything the purchase costs, all instalments included. */
  totalCostMinor: number;
  /** Goals with a monthly contribution; the purchase competes with them for the same money. */
  goals?: DecisionCostGoal[];
}

export interface DecisionCostMonth {
  month: string;
  outflowMinor: number;
  /** Null when the month's income is unknown (beyond what is projected). */
  incomeMinor: number | null;
  /** outflow ÷ income in basis points (2_500 = 25%); null without income. */
  shareBps: number | null;
}

export interface GoalDelay {
  goalId: string;
  label: string;
  /** ⌈remaining ÷ contribution⌉: months to the target at the current pace. */
  monthsToGoalBefore: number;
  /** ⌈(remaining + total cost) ÷ contribution⌉: the same, had the purchase money gone to the goal instead. */
  monthsToGoalAfter: number;
  /** after − before. */
  monthsDelayed: number;
}

export interface DecisionCost {
  incomeBasis: IncomeBasis;
  months: DecisionCostMonth[];
  /** The month the purchase takes the largest share of income. */
  peak: { month: string; shareBps: number } | null;
  /** Sum of outflows ÷ sum of income, over the months with known income. */
  averageShareBps: number | null;
  goalDelays: GoalDelay[];
  reasons: string[];
}

function bps(part: number, whole: number): number {
  return Math.round((part * 10_000) / whole);
}

function percent(shareBps: number): string {
  return `${(shareBps / 100).toFixed(shareBps % 100 === 0 ? 0 : 1)}%`;
}

export function decisionCost(input: DecisionCostInput): DecisionCost {
  assertMinorUnits(input.totalCostMinor, "totalCostMinor");
  const months: DecisionCostMonth[] = Object.keys(input.monthlyOutflowMinor)
    .sort()
    .map((month) => {
      const outflowMinor = input.monthlyOutflowMinor[month]!;
      assertMinorUnits(outflowMinor, `monthlyOutflowMinor.${month}`);
      const income = input.incomeBasis === "none" ? undefined : input.incomeByMonthMinor[month];
      const incomeMinor = income !== undefined && income > 0 ? income : income === undefined ? null : 0;
      return {
        month,
        outflowMinor,
        incomeMinor,
        shareBps: incomeMinor ? bps(outflowMinor, incomeMinor) : null,
      };
    });

  const withShare = months.filter((m): m is DecisionCostMonth & { shareBps: number; incomeMinor: number } => m.shareBps !== null);
  const peakMonth = withShare.reduce<(typeof withShare)[number] | null>(
    (best, m) => (best === null || m.shareBps > best.shareBps ? m : best),
    null,
  );
  const incomeSum = withShare.reduce((sum, m) => sum + m.incomeMinor, 0);
  const outflowSum = withShare.reduce((sum, m) => sum + m.outflowMinor, 0);
  const averageShareBps = incomeSum > 0 ? bps(outflowSum, incomeSum) : null;

  const goalDelays: GoalDelay[] = (input.goals ?? [])
    .filter((goal) => goal.monthlyContributionMinor > 0)
    .map((goal) => {
      const remaining = Math.max(0, goal.remainingMinor);
      const before = Math.ceil(remaining / goal.monthlyContributionMinor);
      const after = Math.ceil((remaining + input.totalCostMinor) / goal.monthlyContributionMinor);
      return { goalId: goal.id, label: goal.label, monthsToGoalBefore: before, monthsToGoalAfter: after, monthsDelayed: after - before };
    });

  const reasons: string[] = [];
  if (input.incomeBasis === "none") {
    reasons.push("no income is projected and there is no income history, so the share of income cannot be computed");
  } else {
    if (input.incomeBasis === "history") {
      reasons.push("no income is projected; each month uses the average monthly income of the last complete months");
    }
    if (peakMonth) {
      reasons.push(`it takes ${percent(peakMonth.shareBps)} of ${peakMonth.month}'s income at its heaviest`);
    }
    const unknown = months.filter((m) => m.incomeMinor === null).length;
    if (unknown > 0) reasons.push(`${unknown} month(s) fall beyond the projected income and have no share`);
  }
  for (const delay of goalDelays) {
    reasons.push(
      `the money would take ${delay.label} ${delay.monthsDelayed} month(s) longer at its monthly contribution (${delay.monthsToGoalBefore} → ${delay.monthsToGoalAfter})`,
    );
  }

  return {
    incomeBasis: input.incomeBasis,
    months,
    peak: peakMonth ? { month: peakMonth.month, shareBps: peakMonth.shareBps } : null,
    averageShareBps,
    goalDelays,
    reasons,
  };
}
