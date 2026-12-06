import { describe, expect, it } from "vitest";
import { calendarYearRange } from "./dates";

describe("calendarYearRange", () => {
  it("maps any date to its calendar year", () => {
    expect(calendarYearRange("2026-06-22")).toEqual({
      start: "2026-01-01",
      end: "2026-12-31",
      label: "2026",
    });
  });

  it("boundary: the first and last day of the year", () => {
    expect(calendarYearRange("2026-01-01").start).toBe("2026-01-01");
    expect(calendarYearRange("2026-12-31").end).toBe("2026-12-31");
  });
});
