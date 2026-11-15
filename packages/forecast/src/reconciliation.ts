import {
  addDaysIso,
  addMonthsClampedIso,
  assertMinorUnits,
  assertValidDate,
  type Confidence,
  type DateString,
  type ForecastEvent,
} from "./forecast";
import type { RecurrenceInterval } from "./projections";

/**
 * Recurring income and expenses against the ledger (PRD R2, R3, §14).
 *
 * A recurring rule is a projection: "the salary arrives on the 25th". The bank
 * credit is the fact. They are different entities, and once the fact arrives the
 * projection must leave the active set — otherwise the forecast opens on a
 * balance that already holds the salary and then adds it again on the 25th.
 *
 * The series is reconstructed from the rule rather than from `nextRunDate`
 * alone, because the job that drafts transactions moves `nextRunDate` on its
 * own schedule: a salary that lands two days early is a fact before the job
 * runs, and one that lands two days late is still owed after it has run.
 */

export interface ReconcilableRule {
  /** `recurring_transactions.id`. */
  id: string;
  accountId: string;
  /** Signed amount of one occurrence, in integer minor units. */
  amountMinor: number;
  interval: RecurrenceInterval;
  /** Any point on the series; the job keeps it at the next one to draft. */
  nextRunDate: DateString;
  /**
   * Day the rule was created. Together with `nextRunDate` it bounds the series
   * from below, so a rule created today does not claim last month's salary.
   */
  createdOn: DateString;
}

/** A transaction that counts toward the ledger (imported, reviewed or posted). */
export interface LedgerFact {
  transactionId: string;
  accountId: string;
  date: DateString;
  amountMinor: number;
  /** The recurring rule this row was drafted from or linked to, if any. */
  recurringRuleId: string | null;
}

/** A settlement already recorded by an earlier run. */
export interface PersistedSettlement {
  ruleId: string;
  occurrenceDate: DateString;
  transactionId: string;
}

/** A draft the recurring job created and nobody has reviewed yet. */
export interface PendingDraft {
  transactionId: string;
  ruleId: string;
  date: DateString;
}

export type OccurrenceStatus =
  /** A fact settled it; it no longer participates in the forecast. */
  | "SETTLED"
  /** More than one fact could settle it. The engine never picks one. */
  | "NEEDS_REVIEW"
  /** Not due yet, or due today, and no fact has arrived. */
  | "EXPECTED"
  /** Past its date but inside the tolerance window: still owed. */
  | "LATE"
  /** Past the tolerance window with no fact. Reported, no longer projected. */
  | "MISSED";

export type SettlementMethod =
  /** Recorded by an earlier run; stable regardless of what arrived since. */
  | "persisted"
  /** The transaction names the rule (an approved draft, or a manual link). */
  | "explicit_link"
  /** Same account, same direction, inside the date and amount tolerance, and the only candidate. */
  | "auto";

export interface OccurrenceReconciliation {
  ruleId: string;
  occurrenceDate: DateString;
  logicalKey: string;
  expectedMinor: number;
  status: OccurrenceStatus;
  settledBy?: { transactionId: string; method: SettlementMethod; date: DateString; amountMinor: number };
  /** Facts that could each settle this occurrence (NEEDS_REVIEW only). */
  candidateTransactionIds: string[];
  /**
   * Further ledger rows that look like this same occurrence after it was
   * settled — typically an approved draft and the bank credit both counted.
   * Reported, never acted on: a person may have approved one of them.
   */
  duplicateSuspectIds: string[];
  reasons: string[];
}

export interface RecurringReconciliation {
  asOf: DateString;
  occurrences: OccurrenceReconciliation[];
  /** Settlements found in this run that are not persisted yet. */
  newSettlements: PersistedSettlement[];
  /** Persisted settlements whose transaction no longer counts toward the ledger. */
  staleSettlements: PersistedSettlement[];
  /** Pending drafts for an occurrence another fact already settled. */
  supersededDrafts: { transactionId: string; ruleId: string; occurrenceDate: DateString; settledByTransactionId: string }[];
}

export interface ReconcileRecurringInput {
  asOf: DateString;
  /** How far back occurrences are reconciled. Defaults to `DEFAULT_LOOKBACK_DAYS`. */
  lookbackDays?: number;
  rules: ReconcilableRule[];
  facts: LedgerFact[];
  settlements?: PersistedSettlement[];
  drafts?: PendingDraft[];
}

/** Long enough to cover the previous monthly occurrence and its window. */
export const DEFAULT_LOOKBACK_DAYS = 45;

/**
 * Relative tolerance on the amount for an automatic match, in basis points.
 * A salary moves with overtime, absences and withholding; a 20% band takes that
 * and still refuses a thirteenth salary or a bonus as "the" monthly credit.
 */
export const AMOUNT_TOLERANCE_BPS = 2_000;

const intervalStep: Record<RecurrenceInterval, { days?: number; months?: number }> = {
  daily: { days: 1 },
  weekly: { days: 7 },
  biweekly: { days: 14 },
  monthly: { months: 1 },
  quarterly: { months: 3 },
  semiannual: { months: 6 },
  yearly: { months: 12 },
};

/**
 * How far from its date a fact may land and still be the occurrence.
 *
 * Five days covers a payday pushed across a weekend and a holiday in either
 * direction. Windows stay under half the interval, so one fact can never fall
 * in two consecutive occurrences of the same rule.
 */
export function matchWindow(interval: RecurrenceInterval): { daysBefore: number; daysAfter: number } {
  switch (interval) {
    case "daily":
      return { daysBefore: 0, daysAfter: 0 };
    case "weekly":
      return { daysBefore: 2, daysAfter: 2 };
    default:
      return { daysBefore: 5, daysAfter: 5 };
  }
}

export function occurrenceLogicalKey(ruleId: string, occurrenceDate: DateString): string {
  return `recurring:rule:${ruleId}:${occurrenceDate}`;
}

function shift(rule: ReconcilableRule, steps: number): DateString {
  const step = intervalStep[rule.interval];
  if (step.days !== undefined) return addDaysIso(rule.nextRunDate, step.days * steps);
  return addMonthsClampedIso(rule.nextRunDate, step.months! * steps, Number(rule.nextRunDate.slice(8, 10)));
}

/** First date the series may occupy: before it the rule did not exist. */
function seriesFloor(rule: ReconcilableRule): DateString {
  return rule.createdOn < rule.nextRunDate ? rule.createdOn : rule.nextRunDate;
}

/**
 * Dates of a rule's series inside `[from, to]`, anchored on `nextRunDate` so
 * that stepping backwards and forwards lands on the same days.
 */
export function seriesDates(rule: ReconcilableRule, from: DateString, to: DateString): DateString[] {
  const floor = seriesFloor(rule);
  const lower = from > floor ? from : floor;
  const before: DateString[] = [];
  for (let k = -1; k > -10_000; k -= 1) {
    const date = shift(rule, k);
    if (date < lower) break;
    if (date <= to) before.push(date);
  }
  const after: DateString[] = [];
  for (let k = 0; k < 10_000; k += 1) {
    const date = shift(rule, k);
    if (date > to) break;
    if (date >= lower) after.push(date);
  }
  return [...before.reverse(), ...after];
}

function daysBetween(from: DateString, to: DateString): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function withinAmountTolerance(expectedMinor: number, actualMinor: number): boolean {
  if (Math.sign(expectedMinor) !== Math.sign(actualMinor)) return false;
  const expected = Math.abs(expectedMinor);
  return Math.abs(Math.abs(actualMinor) - expected) * 10_000 <= expected * AMOUNT_TOLERANCE_BPS;
}

function inWindow(rule: ReconcilableRule, occurrenceDate: DateString, factDate: DateString): boolean {
  const { daysBefore, daysAfter } = matchWindow(rule.interval);
  const offset = daysBetween(occurrenceDate, factDate);
  return offset >= -daysBefore && offset <= daysAfter;
}

function byDateThenId(left: LedgerFact, right: LedgerFact): number {
  return left.date.localeCompare(right.date) || left.transactionId.localeCompare(right.transactionId);
}

/**
 * Matches each recent occurrence of each rule with the fact that settled it.
 *
 * Order of evidence, strongest first:
 * 1. a settlement an earlier run persisted — it does not flip when a second
 *    plausible row shows up later, which is what makes re-running idempotent;
 * 2. a ledger row that names the rule (`recurringRuleId`) — the nearest
 *    occurrence of that rule inside the window;
 * 3. an automatic match: same account, same direction, inside the date window
 *    and the amount tolerance, and the *only* candidate on both sides. Two
 *    plausible rows, or one row plausible for two occurrences, is NEEDS_REVIEW.
 *
 * A fact settles at most one occurrence. Deterministic for a given input.
 */
export function reconcileRecurring(input: ReconcileRecurringInput): RecurringReconciliation {
  assertValidDate(input.asOf, "asOf");
  const lookbackDays = input.lookbackDays ?? DEFAULT_LOOKBACK_DAYS;
  for (const rule of input.rules) {
    assertValidDate(rule.nextRunDate, `rule ${rule.id}.nextRunDate`);
    assertValidDate(rule.createdOn, `rule ${rule.id}.createdOn`);
    assertMinorUnits(rule.amountMinor, `rule ${rule.id}.amountMinor`);
    if (rule.amountMinor === 0) throw new Error(`rule ${rule.id}.amountMinor must not be zero`);
  }
  for (const fact of input.facts) {
    assertValidDate(fact.date, `fact ${fact.transactionId}.date`);
    assertMinorUnits(fact.amountMinor, `fact ${fact.transactionId}.amountMinor`);
  }

  const facts = [...input.facts].sort(byDateThenId);
  const factById = new Map(facts.map((fact) => [fact.transactionId, fact]));
  const consumed = new Set<string>();
  const from = addDaysIso(input.asOf, -lookbackDays);

  interface Slot {
    rule: ReconcilableRule;
    result: OccurrenceReconciliation;
  }
  const slots: Slot[] = [];
  const slotByKey = new Map<string, Slot>();
  const rules = [...input.rules].sort((left, right) => left.id.localeCompare(right.id));
  for (const rule of rules) {
    // An occurrence can only have a fact once its window has opened.
    const to = addDaysIso(input.asOf, matchWindow(rule.interval).daysBefore);
    for (const occurrenceDate of seriesDates(rule, from, to)) {
      const logicalKey = occurrenceLogicalKey(rule.id, occurrenceDate);
      const slot: Slot = {
        rule,
        result: {
          ruleId: rule.id,
          occurrenceDate,
          logicalKey,
          expectedMinor: rule.amountMinor,
          status: "EXPECTED",
          candidateTransactionIds: [],
          duplicateSuspectIds: [],
          reasons: [],
        },
      };
      slots.push(slot);
      slotByKey.set(logicalKey, slot);
    }
  }

  const settle = (slot: Slot, fact: LedgerFact, method: SettlementMethod, reason: string) => {
    slot.result.status = "SETTLED";
    slot.result.settledBy = {
      transactionId: fact.transactionId,
      method,
      date: fact.date,
      amountMinor: fact.amountMinor,
    };
    slot.result.reasons.push(reason);
    consumed.add(fact.transactionId);
  };

  // 1. Persisted settlements.
  const staleSettlements: PersistedSettlement[] = [];
  for (const settlement of input.settlements ?? []) {
    const slot = slotByKey.get(occurrenceLogicalKey(settlement.ruleId, settlement.occurrenceDate));
    const fact = factById.get(settlement.transactionId);
    if (!fact) {
      // Deleted, rejected or sent back to review: it no longer settles anything.
      staleSettlements.push(settlement);
      continue;
    }
    if (!slot) {
      // Outside the lookback, or the rule's dates moved. The fact stays claimed
      // so it cannot settle a second occurrence.
      consumed.add(fact.transactionId);
      continue;
    }
    if (slot.result.status === "SETTLED" || consumed.has(fact.transactionId)) continue;
    settle(slot, fact, "persisted", `settled by transaction ${fact.transactionId} on ${fact.date} (recorded earlier)`);
  }

  // 2. Rows that name their rule.
  for (const fact of facts) {
    if (!fact.recurringRuleId || consumed.has(fact.transactionId)) continue;
    const nearest = slots
      .filter(
        (slot) =>
          slot.rule.id === fact.recurringRuleId &&
          slot.result.status !== "SETTLED" &&
          inWindow(slot.rule, slot.result.occurrenceDate, fact.date),
      )
      .sort(
        (left, right) =>
          Math.abs(daysBetween(left.result.occurrenceDate, fact.date)) -
            Math.abs(daysBetween(right.result.occurrenceDate, fact.date)) ||
          left.result.occurrenceDate.localeCompare(right.result.occurrenceDate),
      )[0];
    if (nearest) {
      settle(nearest, fact, "explicit_link", `transaction ${fact.transactionId} on ${fact.date} was drafted from or linked to this rule`);
    }
  }

  // 3. Automatic matches, decided all at once so the order rules are listed in
  //    cannot change who gets which fact.
  const isCandidate = (slot: Slot, fact: LedgerFact) =>
    !consumed.has(fact.transactionId) &&
    fact.recurringRuleId === null &&
    fact.accountId === slot.rule.accountId &&
    inWindow(slot.rule, slot.result.occurrenceDate, fact.date) &&
    withinAmountTolerance(slot.rule.amountMinor, fact.amountMinor);

  const open = slots.filter((slot) => slot.result.status !== "SETTLED");
  const candidatesOf = new Map<Slot, LedgerFact[]>();
  const slotsOfFact = new Map<string, Slot[]>();
  for (const slot of open) {
    const candidates = facts.filter((fact) => isCandidate(slot, fact));
    candidatesOf.set(slot, candidates);
    for (const fact of candidates) {
      const list = slotsOfFact.get(fact.transactionId) ?? [];
      list.push(slot);
      slotsOfFact.set(fact.transactionId, list);
    }
  }
  for (const slot of open) {
    const candidates = candidatesOf.get(slot)!;
    if (candidates.length === 0) continue;
    const only = candidates[0]!;
    if (candidates.length === 1 && slotsOfFact.get(only.transactionId)!.length === 1) {
      settle(slot, only, "auto", `transaction ${only.transactionId} on ${only.date} is the only credit on this account within the date and amount tolerance`);
      continue;
    }
    slot.result.status = "NEEDS_REVIEW";
    slot.result.candidateTransactionIds = candidates.map((fact) => fact.transactionId);
    slot.result.reasons.push(
      candidates.length > 1
        ? `${candidates.length} transactions could each be this occurrence; none was chosen`
        : `transaction ${only.transactionId} could also be another rule's occurrence; none was chosen`,
    );
  }

  // 4. What is left: owed, late, missed — and doubles of what was settled.
  for (const slot of slots) {
    const { result, rule } = slot;
    if (result.status === "SETTLED") {
      result.duplicateSuspectIds = facts
        .filter(
          (fact) =>
            fact.transactionId !== result.settledBy!.transactionId &&
            !consumed.has(fact.transactionId) &&
            (fact.recurringRuleId === null || fact.recurringRuleId === rule.id) &&
            fact.accountId === rule.accountId &&
            inWindow(rule, result.occurrenceDate, fact.date) &&
            withinAmountTolerance(rule.amountMinor, fact.amountMinor),
        )
        .map((fact) => fact.transactionId);
      if (result.duplicateSuspectIds.length > 0) {
        result.reasons.push(`${result.duplicateSuspectIds.length} more transaction(s) look like this same occurrence and also count toward the balance`);
      }
      continue;
    }
    if (result.status === "NEEDS_REVIEW") continue;
    const { daysAfter } = matchWindow(rule.interval);
    if (result.occurrenceDate >= input.asOf) {
      result.status = "EXPECTED";
      result.reasons.push("no transaction has arrived for it yet");
    } else if (daysBetween(result.occurrenceDate, input.asOf) <= daysAfter) {
      result.status = "LATE";
      result.reasons.push(`past its date, still inside the ${daysAfter}-day tolerance; kept in the forecast as owed`);
    } else {
      result.status = "MISSED";
      result.reasons.push(`no matching transaction within ${daysAfter} days of its date; no longer projected`);
    }
  }

  // 5. Drafts made redundant by a fact.
  const supersededDrafts: RecurringReconciliation["supersededDrafts"] = [];
  for (const draft of input.drafts ?? []) {
    const slot = slots
      .filter((candidate) => candidate.rule.id === draft.ruleId && inWindow(candidate.rule, candidate.result.occurrenceDate, draft.date))
      .sort(
        (left, right) =>
          Math.abs(daysBetween(left.result.occurrenceDate, draft.date)) -
          Math.abs(daysBetween(right.result.occurrenceDate, draft.date)),
      )[0];
    const settledBy = slot?.result.settledBy?.transactionId;
    if (slot && settledBy && settledBy !== draft.transactionId) {
      supersededDrafts.push({
        transactionId: draft.transactionId,
        ruleId: draft.ruleId,
        occurrenceDate: slot.result.occurrenceDate,
        settledByTransactionId: settledBy,
      });
    }
  }

  const occurrences = slots
    .map((slot) => slot.result)
    .sort((left, right) => left.occurrenceDate.localeCompare(right.occurrenceDate) || left.ruleId.localeCompare(right.ruleId));

  return {
    asOf: input.asOf,
    occurrences,
    newSettlements: occurrences
      .filter((occurrence) => occurrence.settledBy && occurrence.settledBy.method !== "persisted")
      .map((occurrence) => ({
        ruleId: occurrence.ruleId,
        occurrenceDate: occurrence.occurrenceDate,
        transactionId: occurrence.settledBy!.transactionId,
      })),
    staleSettlements,
    supersededDrafts,
  };
}

/**
 * The forecast events of one rule, given what has already been reconciled.
 *
 * - SETTLED and NEEDS_REVIEW occurrences are not projected: in both cases the
 *   money is already in the balance, and projecting it again is the double
 *   count this module exists to prevent.
 * - A LATE occurrence is still owed, so it is projected on `range.from` at
 *   MEDIUM confidence — it is overdue, not certain.
 * - Every occurrence after the reconciled ones projects as before, so the
 *   recurrence keeps feeding future months.
 */
export function projectReconciledRecurrence(
  rule: ReconcilableRule & { sourceType: string; confidence: Confidence },
  reconciliation: RecurringReconciliation,
  range: { from: DateString; to: DateString },
): ForecastEvent[] {
  assertValidDate(range.from, "range.from");
  assertValidDate(range.to, "range.to");
  const byDate = new Map(
    reconciliation.occurrences
      .filter((occurrence) => occurrence.ruleId === rule.id)
      .map((occurrence) => [occurrence.occurrenceDate, occurrence]),
  );
  const { daysAfter } = matchWindow(rule.interval);
  const events: ForecastEvent[] = [];
  for (const occurrenceDate of seriesDates(rule, addDaysIso(range.from, -daysAfter), range.to)) {
    const known = byDate.get(occurrenceDate);
    if (known && (known.status === "SETTLED" || known.status === "NEEDS_REVIEW" || known.status === "MISSED")) continue;
    const late = occurrenceDate < range.from;
    // An occurrence the reconciliation never saw is only trusted from today on.
    if (late && known?.status !== "LATE") continue;
    const logicalKey = occurrenceLogicalKey(rule.id, occurrenceDate);
    events.push({
      id: logicalKey,
      logicalKey,
      expectedAt: late ? range.from : occurrenceDate,
      amountMinor: rule.amountMinor,
      sourceType: rule.sourceType,
      confidence: late ? "MEDIUM" : rule.confidence,
    });
  }
  return events;
}

export type StatementCheckStatus = "MATCHES" | "DIVERGES" | "NO_STATEMENT";

export interface StatementCheckAccount {
  accountId: string;
  /** Balance the ledger arrives at. */
  ledgerMinor: number;
  /** The institution's own balance, when one has been observed. */
  statement?: { amountMinor: number; observedAt: string; source: string };
  /**
   * The account's opening balance is re-solved against the statement on every
   * sync, so the two always agree and a difference cannot surface here. A
   * double count then hides in the opening balance instead.
   */
  anchoredToStatement?: boolean;
}

export interface StatementCheckResult {
  accountId: string;
  status: StatementCheckStatus;
  ledgerMinor: number;
  statementMinor: number | null;
  /** statement − ledger. Positive: the ledger is short; negative: it counts too much. */
  differenceMinor: number | null;
  observedAt: string | null;
  /** Settled occurrences on this account that a second ledger row also claims. */
  suspectedDuplicates: { ruleId: string; occurrenceDate: DateString; transactionIds: string[]; amountMinor: number }[];
  reasons: string[];
}

/**
 * Compares each account's ledger with the institution's balance and points at
 * the recurring occurrences counted twice. It explains; it corrects nothing.
 */
export function checkAgainstStatement(
  accounts: StatementCheckAccount[],
  reconciliation: RecurringReconciliation,
  rules: Pick<ReconcilableRule, "id" | "accountId">[],
): StatementCheckResult[] {
  const accountOfRule = new Map(rules.map((rule) => [rule.id, rule.accountId]));
  return accounts.map((account) => {
    assertMinorUnits(account.ledgerMinor, `account ${account.accountId}.ledgerMinor`);
    const suspectedDuplicates = reconciliation.occurrences
      .filter((occurrence) => occurrence.duplicateSuspectIds.length > 0 && accountOfRule.get(occurrence.ruleId) === account.accountId)
      .map((occurrence) => ({
        ruleId: occurrence.ruleId,
        occurrenceDate: occurrence.occurrenceDate,
        transactionIds: [occurrence.settledBy!.transactionId, ...occurrence.duplicateSuspectIds],
        amountMinor: occurrence.expectedMinor,
      }));
    const reasons: string[] = [];
    if (!account.statement) {
      reasons.push("no balance from the institution has been observed for this account");
      return {
        accountId: account.accountId,
        status: "NO_STATEMENT",
        ledgerMinor: account.ledgerMinor,
        statementMinor: null,
        differenceMinor: null,
        observedAt: null,
        suspectedDuplicates,
        reasons,
      };
    }
    assertMinorUnits(account.statement.amountMinor, `account ${account.accountId}.statement.amountMinor`);
    const differenceMinor = account.statement.amountMinor - account.ledgerMinor;
    if (differenceMinor !== 0) {
      reasons.push(
        differenceMinor < 0
          ? "the ledger counts more than the institution reports"
          : "the ledger counts less than the institution reports",
      );
    }
    if (account.anchoredToStatement) {
      reasons.push("the opening balance is re-solved against the institution's balance on every sync, so a double count shows up in the opening balance rather than here");
    }
    if (suspectedDuplicates.length > 0) {
      reasons.push(`${suspectedDuplicates.length} recurring occurrence(s) are claimed by more than one ledger row`);
    }
    return {
      accountId: account.accountId,
      status: differenceMinor === 0 ? "MATCHES" : "DIVERGES",
      ledgerMinor: account.ledgerMinor,
      statementMinor: account.statement.amountMinor,
      differenceMinor,
      observedAt: account.statement.observedAt,
      suspectedDuplicates,
      reasons,
    };
  });
}
