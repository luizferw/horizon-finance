import { describe, expect, it } from "vitest";
import {
  advanceOnePeriod,
  billPaymentWindow,
  billState,
  matchesBillPayment,
  rollDueDateForward,
} from "./schedule";

describe("billState", () => {
  const bill = { nextDueDate: "2026-06-15", recurrence: "monthly" as const, isActive: true };
  it("classifies overdue / due_soon / upcoming", () => {
    expect(billState(bill, "2026-06-20")).toBe("overdue");
    expect(billState(bill, "2026-06-10")).toBe("due_soon");
    expect(billState(bill, "2026-05-01")).toBe("upcoming");
    expect(billState({ ...bill, isActive: false }, "2026-06-20")).toBe("inactive");
  });
});

describe("due date math", () => {
  it("advances one period with end-of-month clamping", () => {
    expect(
      advanceOnePeriod({ nextDueDate: "2026-01-31", recurrence: "monthly", isActive: true }),
    ).toBe("2026-02-28");
  });
  it("rolls forward past today", () => {
    expect(
      rollDueDateForward(
        { nextDueDate: "2026-01-10", recurrence: "monthly", isActive: true },
        "2026-06-11",
      ),
    ).toBe("2026-07-10");
  });
  it("keeps a one-off bill on its date: there is no next period", () => {
    const once = { nextDueDate: "2026-12-11", recurrence: "once" as const, isActive: true };
    expect(advanceOnePeriod(once)).toBe("2026-12-11");
    expect(rollDueDateForward(once, "2027-03-01")).toBe("2026-12-11");
  });
});

describe("matchesBillPayment", () => {
  const bill = { expectedAmountMinor: 99900, nextDueDate: "2026-06-15" };
  it("matches outflows near the amount and date", () => {
    expect(matchesBillPayment(bill, { amountMinor: -99900, date: "2026-06-14" })).toBe(true);
    expect(matchesBillPayment(bill, { amountMinor: -105000, date: "2026-06-18" })).toBe(true);
  });
  it("rejects inflows, far amounts, far dates", () => {
    expect(matchesBillPayment(bill, { amountMinor: 99900, date: "2026-06-15" })).toBe(false);
    expect(matchesBillPayment(bill, { amountMinor: -200000, date: "2026-06-15" })).toBe(false);
    expect(matchesBillPayment(bill, { amountMinor: -99900, date: "2026-07-15" })).toBe(false);
  });
});

describe("billPaymentWindow", () => {
  it("opens half a period before the due date and runs to today", () => {
    expect(billPaymentWindow({ nextDueDate: "2026-12-05", recurrence: "monthly" }, "2026-12-09")).toEqual({
      from: "2026-11-20",
      to: "2026-12-09",
    });
  });

  it("never reaches back to the last payment", () => {
    expect(
      billPaymentWindow({ nextDueDate: "2026-12-05", recurrence: "monthly", lastPaidDate: "2026-11-25" }, "2026-12-09"),
    ).toEqual({ from: "2026-11-26", to: "2026-12-09" });
  });

  it("is closed while the occurrence is too far ahead", () => {
    expect(billPaymentWindow({ nextDueDate: "2027-01-05", recurrence: "monthly" }, "2026-12-09")).toBeNull();
  });
});
