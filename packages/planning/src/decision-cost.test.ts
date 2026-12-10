import { describe, expect, it } from "vitest";
import { decisionCost } from "./decision-cost";

describe("decisionCost", () => {
  it("reads each instalment against that month's income", () => {
    const cost = decisionCost({
      monthlyOutflowMinor: { "2027-02": 50_000, "2027-01": 50_000, "2027-03": 50_000 },
      incomeByMonthMinor: { "2027-01": 500_000, "2027-02": 400_000 },
      incomeBasis: "projected",
      totalCostMinor: 150_000,
    });
    expect(cost.months).toEqual([
      { month: "2027-01", outflowMinor: 50_000, incomeMinor: 500_000, shareBps: 1_000 },
      { month: "2027-02", outflowMinor: 50_000, incomeMinor: 400_000, shareBps: 1_250 },
      { month: "2027-03", outflowMinor: 50_000, incomeMinor: null, shareBps: null },
    ]);
    expect(cost.peak).toEqual({ month: "2027-02", shareBps: 1_250 });
    // 100k over 900k, the months with known income only.
    expect(cost.averageShareBps).toBe(1_111);
    expect(cost.reasons).toContain("1 month(s) fall beyond the projected income and have no share");
  });

  it("delays a goal by what the purchase would have saved", () => {
    const cost = decisionCost({
      monthlyOutflowMinor: { "2027-01": 300_000 },
      incomeByMonthMinor: {},
      incomeBasis: "none",
      totalCostMinor: 300_000,
      goals: [
        { id: "g", label: "Reserva", monthlyContributionMinor: 100_000, remainingMinor: 1_150_000 },
        { id: "z", label: "Paused", monthlyContributionMinor: 0, remainingMinor: 10 },
      ],
    });
    expect(cost.goalDelays).toEqual([
      { goalId: "g", label: "Reserva", monthsToGoalBefore: 12, monthsToGoalAfter: 15, monthsDelayed: 3 },
    ]);
    expect(cost.peak).toBeNull();
    expect(cost.averageShareBps).toBeNull();
    expect(cost.months[0]!.shareBps).toBeNull();
  });

  it("treats a month with zero income as no share rather than infinite", () => {
    const cost = decisionCost({
      monthlyOutflowMinor: { "2027-01": 10_000 },
      incomeByMonthMinor: { "2027-01": 0 },
      incomeBasis: "projected",
      totalCostMinor: 10_000,
    });
    expect(cost.months[0]).toMatchObject({ incomeMinor: 0, shareBps: null });
  });
});
