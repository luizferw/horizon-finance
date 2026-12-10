import { assertMinorUnits } from "@horizon/forecast";
import type { IncomeBasis } from "./decision-cost";

/**
 * How much of the coming months card instalments already take, and when that
 * lets go. Pure arithmetic on parcels the ledger already knows (PRD R6): the
 * parcels themselves are in the forecast through each card's statement (R4);
 * this only regroups them by month and reads them against income.
 */

export interface CommittedParcel {
  planId: string;
  /** The purchase, for explanations. */
  label: string;
  /** `YYYY-MM` of the statement due date that collects it. */
  month: string;
  /** Positive. */
  amountMinor: number;
}

export interface InstallmentCommitmentInput {
  /** The months to report, `YYYY-MM`, in order. */
  months: string[];
  parcels: CommittedParcel[];
  /** Income per `YYYY-MM`; a month absent here has no known income. */
  incomeByMonthMinor: Record<string, number>;
  incomeBasis: IncomeBasis;
}

export interface CommitmentMonth {
  month: string;
  /** Every parcel due that month, summed. */
  totalMinor: number;
  /** Plans with a parcel that month. */
  planCount: number;
  incomeMinor: number | null;
  /** total ÷ income in basis points; null without income. */
  shareBps: number | null;
}

export interface EndingPlan {
  planId: string;
  label: string;
  /** Its parcel in its last month. */
  lastParcelMinor: number;
  /** `YYYY-MM` of its last parcel. */
  lastMonth: string;
}

export interface CommitmentDrop {
  /** The first month at the lower level. */
  month: string;
  fromMinor: number;
  toMinor: number;
  /** fromMinor − toMinor. */
  dropMinor: number;
  /** The plans whose last parcel falls in the month before, largest first. */
  endingPlans: EndingPlan[];
}

export interface InstallmentCommitment {
  incomeBasis: IncomeBasis;
  months: CommitmentMonth[];
  /** The largest month-to-month fall inside the window: when the commitment lets go. Null if it never falls. */
  drop: CommitmentDrop | null;
  /** Every plan ending inside the window, by month, then largest last parcel first. */
  endingPlans: EndingPlan[];
  /** Parcels after the window, summed, so the reader knows what still runs on. */
  beyondWindowMinor: number;
  reasons: string[];
}

function bps(part: number, whole: number): number {
  return Math.round((part * 10_000) / whole);
}

export function installmentCommitment(input: InstallmentCommitmentInput): InstallmentCommitment {
  const window = new Set(input.months);
  const last = input.months.at(-1);
  const totals = new Map<string, number>();
  const plansIn = new Map<string, Set<string>>();
  const lastOfPlan = new Map<string, EndingPlan>();
  let beyondWindowMinor = 0;

  for (const parcel of input.parcels) {
    assertMinorUnits(parcel.amountMinor, `parcel ${parcel.planId}.amountMinor`);
    const known = lastOfPlan.get(parcel.planId);
    if (!known || parcel.month > known.lastMonth) {
      lastOfPlan.set(parcel.planId, {
        planId: parcel.planId,
        label: parcel.label,
        lastParcelMinor: parcel.amountMinor,
        lastMonth: parcel.month,
      });
    } else if (parcel.month === known.lastMonth) {
      known.lastParcelMinor += parcel.amountMinor;
    }
    if (window.has(parcel.month)) {
      totals.set(parcel.month, (totals.get(parcel.month) ?? 0) + parcel.amountMinor);
      plansIn.set(parcel.month, (plansIn.get(parcel.month) ?? new Set()).add(parcel.planId));
    } else if (last && parcel.month > last) {
      beyondWindowMinor += parcel.amountMinor;
    }
  }

  const months: CommitmentMonth[] = input.months.map((month) => {
    const totalMinor = totals.get(month) ?? 0;
    const income = input.incomeBasis === "none" ? undefined : input.incomeByMonthMinor[month];
    const incomeMinor = income === undefined ? null : income;
    return {
      month,
      totalMinor,
      planCount: plansIn.get(month)?.size ?? 0,
      incomeMinor,
      shareBps: incomeMinor && incomeMinor > 0 ? bps(totalMinor, incomeMinor) : null,
    };
  });

  const endingPlans = [...lastOfPlan.values()]
    .filter((plan) => window.has(plan.lastMonth))
    .sort((a, b) => a.lastMonth.localeCompare(b.lastMonth) || b.lastParcelMinor - a.lastParcelMinor);

  let drop: CommitmentDrop | null = null;
  for (let i = 1; i < months.length; i += 1) {
    const fall = months[i - 1]!.totalMinor - months[i]!.totalMinor;
    if (fall > 0 && (drop === null || fall > drop.dropMinor)) {
      drop = {
        month: months[i]!.month,
        fromMinor: months[i - 1]!.totalMinor,
        toMinor: months[i]!.totalMinor,
        dropMinor: fall,
        endingPlans: endingPlans
          .filter((plan) => plan.lastMonth === months[i - 1]!.month)
          .sort((a, b) => b.lastParcelMinor - a.lastParcelMinor),
      };
    }
  }

  const reasons: string[] = [];
  if (input.incomeBasis === "history") {
    reasons.push("no income is projected; each month uses the average monthly income of the last complete months");
  } else if (input.incomeBasis === "none") {
    reasons.push("no income is projected and there is no income history, so the share of income cannot be computed");
  }
  if (drop) {
    reasons.push(
      `the commitment falls most in ${drop.month}, by ${drop.dropMinor} (from ${drop.fromMinor} to ${drop.toMinor}), as ${drop.endingPlans.length} plan(s) end the month before`,
    );
  }
  if (beyondWindowMinor > 0) reasons.push(`${beyondWindowMinor} in parcels still runs past the window`);

  return { incomeBasis: input.incomeBasis, months, drop, endingPlans, beyondWindowMinor, reasons };
}
