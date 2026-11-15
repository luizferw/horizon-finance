import { describe, expect, it } from "vitest";
import { buildForecast } from "./forecast";
import {
  checkAgainstStatement,
  projectReconciledRecurrence,
  reconcileRecurring,
  seriesDates,
  type LedgerFact,
  type ReconcilableRule,
} from "./reconciliation";

const salary: ReconcilableRule = {
  id: "salary",
  accountId: "bank",
  amountMinor: 750_000,
  interval: "monthly",
  nextRunDate: "2026-11-25",
  createdOn: "2026-01-10",
};

const fact = (id: string, date: string, amountMinor = 750_000, extra: Partial<LedgerFact> = {}): LedgerFact => ({
  transactionId: id,
  accountId: "bank",
  date,
  amountMinor,
  recurringRuleId: null,
  ...extra,
});

const projected = { ...salary, sourceType: "recurring_rule", confidence: "HIGH" as const };

function occurrence(result: ReturnType<typeof reconcileRecurring>, date: string) {
  const found = result.occurrences.find((item) => item.occurrenceDate === date);
  if (!found) throw new Error(`no occurrence on ${date}`);
  return found;
}

describe("seriesDates", () => {
  it("steps both ways from nextRunDate on the same anchor day", () => {
    expect(seriesDates({ ...salary, nextRunDate: "2026-03-31" }, "2026-01-01", "2026-05-31")).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
    ]);
  });

  it("never reaches before the rule existed", () => {
    expect(seriesDates({ ...salary, createdOn: "2026-11-01" }, "2026-08-01", "2026-12-31")).toEqual([
      "2026-11-25",
      "2026-12-25",
    ]);
  });
});

describe("reconcileRecurring", () => {
  it("settles an early salary so the forecast does not add it again (R3)", () => {
    const result = reconcileRecurring({ asOf: "2026-11-23", rules: [salary], facts: [fact("tx-1", "2026-11-23")] });

    expect(occurrence(result, "2026-11-25")).toMatchObject({
      status: "SETTLED",
      settledBy: { transactionId: "tx-1", method: "auto" },
    });
    expect(result.newSettlements).toEqual([{ ruleId: "salary", occurrenceDate: "2026-11-25", transactionId: "tx-1" }]);

    const events = projectReconciledRecurrence(projected, result, { from: "2026-11-23", to: "2027-01-31" });
    expect(events.map((event) => event.expectedAt)).toEqual(["2026-12-25", "2027-01-25"]);
  });

  it("the opening balance plus the projection counts the salary exactly once", () => {
    // The bank balance already holds the credit that landed on the 23rd.
    const openingBalanceMinor = 100_000 + 750_000;
    const result = reconcileRecurring({ asOf: "2026-11-23", rules: [salary], facts: [fact("tx-1", "2026-11-23")] });
    const forecast = buildForecast({
      asOf: "2026-11-23",
      horizonEnd: "2026-11-30",
      balances: [{ accountId: "bank", amountMinor: openingBalanceMinor, observedAt: "2026-11-23" }],
      events: projectReconciledRecurrence(projected, result, { from: "2026-11-23", to: "2026-11-30" }),
    });
    expect(forecast.days.at(-1)!.closingBalanceMinor).toBe(850_000);
  });

  it("keeps a late salary owed inside the window, projected today at MEDIUM", () => {
    // The job already moved nextRunDate to December.
    const rule = { ...projected, nextRunDate: "2026-12-25" };
    const result = reconcileRecurring({ asOf: "2026-11-27", rules: [rule], facts: [] });

    expect(occurrence(result, "2026-11-25").status).toBe("LATE");
    const events = projectReconciledRecurrence(rule, result, { from: "2026-11-27", to: "2026-12-31" });
    expect(events).toEqual([
      expect.objectContaining({ expectedAt: "2026-11-27", confidence: "MEDIUM", logicalKey: "recurring:rule:salary:2026-11-25" }),
      expect.objectContaining({ expectedAt: "2026-12-25", confidence: "HIGH" }),
    ]);
  });

  it("stops projecting an occurrence once it is past the window with no fact", () => {
    const rule = { ...projected, nextRunDate: "2026-12-25" };
    const result = reconcileRecurring({ asOf: "2026-12-02", rules: [rule], facts: [] });

    expect(occurrence(result, "2026-11-25").status).toBe("MISSED");
    const events = projectReconciledRecurrence(rule, result, { from: "2026-12-02", to: "2026-12-31" });
    expect(events.map((event) => event.expectedAt)).toEqual(["2026-12-25"]);
  });

  it("matches a salary that varied within the tolerance, and refuses a bonus outside it", () => {
    const varied = reconcileRecurring({ asOf: "2026-11-26", rules: [salary], facts: [fact("tx-1", "2026-11-25", 812_340)] });
    expect(occurrence(varied, "2026-11-25").status).toBe("SETTLED");

    const bonus = reconcileRecurring({ asOf: "2026-11-26", rules: [salary], facts: [fact("tx-1", "2026-11-25", 1_500_000)] });
    expect(occurrence(bonus, "2026-11-25").status).toBe("LATE");
  });

  it("ignores rows on another account, in the other direction, or outside the window", () => {
    const result = reconcileRecurring({
      asOf: "2026-11-26",
      rules: [salary],
      facts: [
        fact("other-account", "2026-11-25", 750_000, { accountId: "savings" }),
        fact("debit", "2026-11-25", -750_000),
        fact("too-early", "2026-11-19"),
      ],
    });
    expect(occurrence(result, "2026-11-25").status).toBe("LATE");
  });

  it("never chooses between two plausible credits (§14)", () => {
    const result = reconcileRecurring({
      asOf: "2026-11-26",
      rules: [salary],
      facts: [fact("tx-a", "2026-11-24"), fact("tx-b", "2026-11-25", 760_000)],
    });
    expect(occurrence(result, "2026-11-25")).toMatchObject({
      status: "NEEDS_REVIEW",
      candidateTransactionIds: ["tx-a", "tx-b"],
    });
    expect(result.newSettlements).toEqual([]);
    // Either way the money is in the balance: not projected again.
    expect(projectReconciledRecurrence(projected, result, { from: "2026-11-26", to: "2026-11-30" })).toEqual([]);
  });

  it("does not hand one credit to two rules that both fit it", () => {
    const second = { ...salary, id: "second-job" };
    const result = reconcileRecurring({ asOf: "2026-11-26", rules: [salary, second], facts: [fact("tx-1", "2026-11-25")] });
    expect(result.occurrences.filter((item) => item.occurrenceDate === "2026-11-25").map((item) => item.status)).toEqual([
      "NEEDS_REVIEW",
      "NEEDS_REVIEW",
    ]);
  });

  it("prefers a row that names the rule, and reports the bank credit that doubles it", () => {
    // The job's draft was approved by hand, then the bank credit arrived too.
    const result = reconcileRecurring({
      asOf: "2026-11-26",
      rules: [salary],
      facts: [fact("approved-draft", "2026-11-25", 750_000, { recurringRuleId: "salary" }), fact("bank", "2026-11-24")],
    });
    expect(occurrence(result, "2026-11-25")).toMatchObject({
      status: "SETTLED",
      settledBy: { transactionId: "approved-draft", method: "explicit_link" },
      duplicateSuspectIds: ["bank"],
    });
  });

  it("is idempotent: a persisted settlement holds when a second credit shows up later", () => {
    const first = reconcileRecurring({ asOf: "2026-11-25", rules: [salary], facts: [fact("tx-1", "2026-11-25")] });
    const second = reconcileRecurring({
      asOf: "2026-11-27",
      rules: [salary],
      facts: [fact("tx-1", "2026-11-25"), fact("tx-2", "2026-11-26")],
      settlements: first.newSettlements,
    });
    expect(occurrence(second, "2026-11-25")).toMatchObject({
      status: "SETTLED",
      settledBy: { transactionId: "tx-1", method: "persisted" },
      duplicateSuspectIds: ["tx-2"],
    });
    expect(second.newSettlements).toEqual([]);

    // Running again with the same input changes nothing.
    expect(reconcileRecurring({
      asOf: "2026-11-27",
      rules: [salary],
      facts: [fact("tx-1", "2026-11-25"), fact("tx-2", "2026-11-26")],
      settlements: first.newSettlements,
    })).toEqual(second);
  });

  it("drops a settlement whose transaction no longer counts", () => {
    const settlement = { ruleId: "salary", occurrenceDate: "2026-11-25", transactionId: "deleted" };
    const result = reconcileRecurring({ asOf: "2026-11-26", rules: [salary], facts: [], settlements: [settlement] });
    expect(result.staleSettlements).toEqual([settlement]);
    expect(occurrence(result, "2026-11-25").status).toBe("LATE");
  });

  it("supersedes the job's pending draft once the bank credit settled the occurrence", () => {
    const result = reconcileRecurring({
      asOf: "2026-11-25",
      rules: [{ ...salary, nextRunDate: "2026-12-25" }],
      facts: [fact("bank", "2026-11-24")],
      drafts: [{ transactionId: "draft", ruleId: "salary", date: "2026-11-25" }],
    });
    expect(result.supersededDrafts).toEqual([
      { transactionId: "draft", ruleId: "salary", occurrenceDate: "2026-11-25", settledByTransactionId: "bank" },
    ]);
  });

  it("does not depend on the order of rules or facts", () => {
    const second = { ...salary, id: "rent", amountMinor: -180_000, nextRunDate: "2026-11-10" };
    const facts = [fact("tx-1", "2026-11-25"), fact("rent-paid", "2026-11-10", -180_000)];
    const forward = reconcileRecurring({ asOf: "2026-11-26", rules: [salary, second], facts });
    const reversed = reconcileRecurring({ asOf: "2026-11-26", rules: [second, salary], facts: [...facts].reverse() });
    expect(reversed).toEqual(forward);
  });
});

describe("checkAgainstStatement", () => {
  it("measures the ledger against the institution and names the doubled occurrence", () => {
    const reconciliation = reconcileRecurring({
      asOf: "2026-11-26",
      rules: [salary],
      facts: [fact("approved-draft", "2026-11-25", 750_000, { recurringRuleId: "salary" }), fact("bank", "2026-11-24")],
    });
    const [result] = checkAgainstStatement(
      [{ accountId: "bank", ledgerMinor: 1_600_000, statement: { amountMinor: 850_000, observedAt: "2026-11-26", source: "pluggy" } }],
      reconciliation,
      [salary],
    );
    expect(result).toMatchObject({
      status: "DIVERGES",
      differenceMinor: -750_000,
      suspectedDuplicates: [{ ruleId: "salary", occurrenceDate: "2026-11-25", transactionIds: ["approved-draft", "bank"] }],
    });
  });

  it("reports an account with no observed balance instead of assuming it matches", () => {
    const reconciliation = reconcileRecurring({ asOf: "2026-11-26", rules: [], facts: [] });
    expect(checkAgainstStatement([{ accountId: "cash", ledgerMinor: 5_000 }], reconciliation, [])[0]!.status).toBe("NO_STATEMENT");
  });
});
