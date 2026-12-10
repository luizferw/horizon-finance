import { describe, expect, it } from "vitest";
import { projectSavingsContribution } from "./savings";

const contribution = { id: "g1", amountMinor: 100_000, day: 5, startDate: "2026-11-01" };

describe("projectSavingsContribution", () => {
  it("holds the current month's amount as owed today and projects each later month on its day", () => {
    const { occurrences, events } = projectSavingsContribution({
      asOf: "2026-12-10",
      horizonEnd: "2027-02-28",
      contribution,
      credits: [],
    });
    expect(occurrences.map((o) => [o.occurrenceDate, o.status])).toEqual([
      ["2026-11-05", "MISSED"],
      ["2026-12-05", "OWED"],
      ["2027-01-05", "EXPECTED"],
      ["2027-02-05", "EXPECTED"],
    ]);
    expect(events.map((e) => [e.expectedAt, e.amountMinor, e.confidence])).toEqual([
      ["2026-12-10", -100_000, "MEDIUM"],
      ["2027-01-05", -100_000, "HIGH"],
      ["2027-02-05", -100_000, "HIGH"],
    ]);
  });

  it("is settled by money that arrived in the account, in one move or several", () => {
    const { occurrences, events } = projectSavingsContribution({
      asOf: "2026-12-10",
      horizonEnd: "2026-12-31",
      contribution,
      credits: [
        { date: "2026-11-27", amountMinor: 30_000 }, // 8 days early: counts toward Dec 5
        { date: "2026-12-06", amountMinor: 70_000 },
        { date: "2026-11-24", amountMinor: 50_000 }, // before the Dec window: November's
      ],
    });
    const dec = occurrences.find((o) => o.occurrenceDate === "2026-12-05")!;
    expect(dec).toMatchObject({ savedMinor: 100_000, remainingMinor: 0, status: "SAVED", window: { from: "2026-11-25", to: "2026-12-25" } });
    expect(occurrences.find((o) => o.occurrenceDate === "2026-11-05")).toMatchObject({ savedMinor: 50_000, status: "MISSED" });
    expect(events).toEqual([]);
  });

  it("owes only what is missing, and discounts an early credit from the next month", () => {
    const { events } = projectSavingsContribution({
      asOf: "2026-12-28",
      horizonEnd: "2027-01-31",
      contribution,
      credits: [
        { date: "2026-12-05", amountMinor: 40_000 },
        { date: "2026-12-27", amountMinor: 25_000 }, // inside January's window
      ],
    });
    expect(events.map((e) => [e.expectedAt, e.amountMinor])).toEqual([
      ["2026-12-28", -60_000],
      ["2027-01-05", -75_000],
    ]);
  });

  it("starts on the first occurrence on or after the start date, owing nothing before it", () => {
    const { occurrences, events } = projectSavingsContribution({
      asOf: "2026-12-30",
      horizonEnd: "2027-01-31",
      contribution: { ...contribution, startDate: "2026-12-30" },
      // Inside January's window (from Dec 26) but before the start date.
      credits: [{ date: "2026-12-28", amountMinor: 100_000 }],
    });
    expect(occurrences.map((o) => o.occurrenceDate)).toEqual(["2027-01-05"]);
    // A credit from before the start date does not pay the first month.
    expect(events).toEqual([expect.objectContaining({ expectedAt: "2027-01-05", amountMinor: -100_000 })]);
  });

  it("clamps day 31 to short months", () => {
    const { occurrences } = projectSavingsContribution({
      asOf: "2027-01-31",
      horizonEnd: "2027-03-31",
      contribution: { ...contribution, day: 31, startDate: "2027-01-01" },
      credits: [],
    });
    expect(occurrences.map((o) => o.occurrenceDate)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });
});
