import { describe, expect, it } from "vitest";
import {
  computeConfidence,
  confidenceBand,
  type ConfidenceInput,
} from "./calc";

const base: ConfidenceInput = {
  liquidAssetsMinor: 0,
  avgMonthlySpendMinor: 0,
  incomeThisMonthMinor: 0,
  expenseThisMonthMinor: 0,
  budgetsTotal: 0,
  budgetsOver: 0,
  upcomingBillsTotalMinor: 0,
  billsOverdue: 0,
  goalsTotal: 0,
  goalsOnTrack: 0,
};

describe("confidenceBand", () => {
  it("maps scores to bands", () => {
    expect(confidenceBand(90)).toBe("secure");
    expect(confidenceBand(70)).toBe("steady");
    expect(confidenceBand(50)).toBe("finding");
    expect(confidenceBand(20)).toBe("stretched");
  });
});

describe("computeConfidence", () => {
  it("drops factors that don't apply and renormalises weights", () => {
    // Only goals applies (one of two on pace) → its weight is 1 and the score
    // is its score.
    const r = computeConfidence({ ...base, goalsTotal: 2, goalsOnTrack: 1 });
    expect(r.factors.map((f) => f.key)).toEqual(["goals"]);
    expect(r.factors[0]!.weight).toBeCloseTo(1);
    expect(r.score).toBe(50);
  });

  it("has no upkeep factor: the review inbox is gone (PRD R10)", () => {
    const r = computeConfidence({
      ...base,
      liquidAssetsMinor: 6_000_00,
      avgMonthlySpendMinor: 1_000_00,
      goalsTotal: 1,
      goalsOnTrack: 0,
    });
    expect(r.factors.map((f) => f.key)).toEqual(["runway", "goals"]);
    // Base weights 30% and 10%, renormalised over the two that apply.
    expect(r.factors[0]!.weight).toBeCloseTo(0.75);
    expect(r.factors[1]!.weight).toBeCloseTo(0.25);
    // runway 6 months = 100, goals 0 on pace = 0 → 0.75·100 + 0.25·0.
    expect(r.score).toBe(75);
  });

  it("reports no composite when no factor applies", () => {
    const r = computeConfidence(base);
    expect(r.factors).toEqual([]);
    expect(r.score).toBe(0);
    expect(r.band).toBe("finding");
    expect(r.onTop).toBe(true);
  });

  it("onTop only depends on overdue bills", () => {
    expect(computeConfidence({ ...base, billsOverdue: 1 }).onTop).toBe(false);
  });

  it("obligations are not covered when the net liquid balance is negative", () => {
    const r = computeConfidence({
      ...base,
      liquidAssetsMinor: -457_200,
      avgMonthlySpendMinor: 500_000,
      upcomingBillsTotalMinor: 2_690,
    });
    const obligations = r.factors.find((f) => f.key === "obligations")!;
    expect(obligations.score).toBe(55);
    expect(obligations.note).toBe("What's due exceeds your cash");
    expect(r.factors.find((f) => f.key === "runway")!.score).toBe(0);
  });

  it("a healthy financial picture lands secure", () => {
    const r = computeConfidence({
      ...base,
      liquidAssetsMinor: 6_000_00, // 6 months at 1L/mo
      avgMonthlySpendMinor: 1_000_00,
      incomeThisMonthMinor: 1_500_00,
      expenseThisMonthMinor: 1_000_00, // ~33% saved
      budgetsTotal: 3,
      budgetsOver: 0,
      upcomingBillsTotalMinor: 50_00,
      billsOverdue: 0,
      goalsTotal: 2,
      goalsOnTrack: 2,
    });
    expect(r.band).toBe("secure");
    expect(r.weighing).toHaveLength(0);
    expect(r.onTop).toBe(true);
  });

  it("overdue bills and overspend pull confidence down and surface as weighing", () => {
    const r = computeConfidence({
      ...base,
      liquidAssetsMinor: 20_00,
      avgMonthlySpendMinor: 1_000_00, // ~0 months runway
      incomeThisMonthMinor: 1_000_00,
      expenseThisMonthMinor: 1_300_00, // overspending
      budgetsTotal: 3,
      budgetsOver: 3,
      upcomingBillsTotalMinor: 500_00,
      billsOverdue: 2,
    });
    expect(r.score).toBeLessThan(42);
    expect(r.band).toBe("stretched");
    expect(r.weighing.length).toBeGreaterThan(0);
    expect(r.onTop).toBe(false);
    // Weakest factor sorts first.
    expect(r.weighing[0]!.score).toBeLessThanOrEqual(r.weighing.at(-1)!.score);
  });

  it("scores stay clamped to 0–100", () => {
    const r = computeConfidence({
      ...base,
      liquidAssetsMinor: 999_999_00,
      avgMonthlySpendMinor: 1_00,
      incomeThisMonthMinor: 100_00,
      expenseThisMonthMinor: 0,
    });
    for (const f of r.factors) {
      expect(f.score).toBeGreaterThanOrEqual(0);
      expect(f.score).toBeLessThanOrEqual(100);
    }
    expect(r.score).toBeLessThanOrEqual(100);
  });
});
