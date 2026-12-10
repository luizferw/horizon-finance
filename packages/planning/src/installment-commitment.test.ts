import { describe, expect, it } from "vitest";
import { installmentCommitment } from "./installment-commitment";

const months = ["2027-01", "2027-02", "2027-03", "2027-04"];
const parcel = (planId: string, month: string, amountMinor: number) => ({ planId, label: planId, month, amountMinor });

describe("installmentCommitment", () => {
  it("sums parcels per month and reads them against income", () => {
    const result = installmentCommitment({
      months,
      parcels: [
        parcel("tv", "2027-01", 30_000),
        parcel("tv", "2027-02", 30_000),
        parcel("sofa", "2027-01", 70_000),
        parcel("sofa", "2027-02", 70_000),
        parcel("sofa", "2027-03", 70_000),
        parcel("car", "2027-04", 10_000),
        parcel("car", "2027-05", 10_000),
      ],
      incomeByMonthMinor: { "2027-01": 500_000, "2027-02": 500_000, "2027-03": 500_000 },
      incomeBasis: "projected",
    });
    expect(result.months).toEqual([
      { month: "2027-01", totalMinor: 100_000, planCount: 2, incomeMinor: 500_000, shareBps: 2_000 },
      { month: "2027-02", totalMinor: 100_000, planCount: 2, incomeMinor: 500_000, shareBps: 2_000 },
      { month: "2027-03", totalMinor: 70_000, planCount: 1, incomeMinor: 500_000, shareBps: 1_400 },
      { month: "2027-04", totalMinor: 10_000, planCount: 1, incomeMinor: null, shareBps: null },
    ]);
    // The sofa ending in March lets go of 60k in April, more than the TV's 30k in March.
    expect(result.drop).toEqual({
      month: "2027-04",
      fromMinor: 70_000,
      toMinor: 10_000,
      dropMinor: 60_000,
      endingPlans: [{ planId: "sofa", label: "sofa", lastParcelMinor: 70_000, lastMonth: "2027-03" }],
    });
    expect(result.endingPlans.map((p) => [p.planId, p.lastMonth])).toEqual([
      ["tv", "2027-02"],
      ["sofa", "2027-03"],
    ]);
    expect(result.beyondWindowMinor).toBe(10_000);
  });

  it("has no drop when the commitment never falls", () => {
    const result = installmentCommitment({
      months,
      parcels: months.map((m) => parcel("long", m, 5_000)),
      incomeByMonthMinor: {},
      incomeBasis: "none",
    });
    expect(result.drop).toBeNull();
    expect(result.months.every((m) => m.shareBps === null)).toBe(true);
  });
});
