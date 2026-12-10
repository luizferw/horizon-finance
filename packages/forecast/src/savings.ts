import {
  addDaysIso,
  addMonthsClampedIso,
  assertMinorUnits,
  assertValidDate,
  type DateString,
  type ForecastEvent,
} from "./forecast";

/**
 * "Pay yourself first": a monthly amount moved into a savings account on a
 * fixed day (usually salary day), held as committed in the cash forecast so
 * safe-to-spend discounts it before any spending.
 *
 * It is a projection, never a transaction (PRD R2, R10). The savings account is
 * outside the spendable position, so the real transfer into it lowers the
 * opening balance by itself (PRD R5: a transfer between your own accounts is
 * not an expense); the projection for that month must then shrink by what
 * arrived, or the forecast would take the money out twice.
 *
 * Settlement is by amount, not by one matching row: every credit to the
 * savings account inside an occurrence's window counts toward it, so saving in
 * two or three moves settles the month just as one move does.
 */

export interface SavingsContribution {
  /** The goal id. */
  id: string;
  /** Positive: what to put aside each month, in integer minor units. */
  amountMinor: number;
  /** Day of month (1–31, clamped to the month's last day). */
  day: number;
  /** First day contributions are owed; the first occurrence is on or after it. */
  startDate: DateString;
}

/** Money that arrived in the savings account (always positive). */
export interface SavingsCredit {
  date: DateString;
  amountMinor: number;
}

/**
 * A credit this many days before an occurrence's date already counts toward
 * it — the salary and the transfer landing a few days early. The window runs
 * from there up to the same point before the next occurrence, so windows are
 * contiguous and a credit belongs to exactly one occurrence.
 */
export const SAVINGS_EARLY_DAYS = 10;

export type SavingsOccurrenceStatus =
  /** The credits in its window cover it. Not projected. */
  | "SAVED"
  /** Its date passed this cycle and it is not covered: the rest is owed today. */
  | "OWED"
  /** Its date is ahead. What already arrived early is discounted. */
  | "EXPECTED"
  /** An earlier cycle that ended uncovered. Reported, no longer projected. */
  | "MISSED";

export interface SavingsOccurrence {
  goalId: string;
  occurrenceDate: DateString;
  /** First and last day whose credits count toward it. */
  window: { from: DateString; to: DateString };
  expectedMinor: number;
  savedMinor: number;
  /** expected − saved, never negative. */
  remainingMinor: number;
  status: SavingsOccurrenceStatus;
}

export interface ProjectSavingsInput {
  asOf: DateString;
  horizonEnd: DateString;
  contribution: SavingsContribution;
  credits: SavingsCredit[];
  /** How many past cycles to report. Default 2. */
  pastCycles?: number;
}

export interface SavingsProjection {
  occurrences: SavingsOccurrence[];
  /** Outflows from spendable cash: negative amounts. */
  events: ForecastEvent[];
}

function occurrenceOnOrAfter(date: DateString, day: number): DateString {
  const sameMonth = addMonthsClampedIso(`${date.slice(0, 8)}01`, 0, day);
  return sameMonth >= date ? sameMonth : addMonthsClampedIso(`${date.slice(0, 8)}01`, 1, day);
}

function nextOccurrence(date: DateString, day: number): DateString {
  return addMonthsClampedIso(`${date.slice(0, 8)}01`, 1, day);
}

function previousOccurrence(date: DateString, day: number): DateString {
  return addMonthsClampedIso(`${date.slice(0, 8)}01`, -1, day);
}

export function savingsLogicalKey(goalId: string, occurrenceDate: DateString): string {
  return `savings:goal:${goalId}:${occurrenceDate}`;
}

/**
 * The occurrences of one contribution around `asOf` and the cash events they
 * still owe.
 *
 * - The current cycle (latest occurrence on or before `asOf`) projects what is
 *   still missing on `asOf`: you meant to put it aside, so it stays out of
 *   spendable money until it is saved or the next cycle begins.
 * - Each later occurrence up to `horizonEnd` projects its amount on its date,
 *   less any credit that already arrived inside its window.
 * - Earlier cycles are reported (SAVED or MISSED) and never projected.
 */
export function projectSavingsContribution(input: ProjectSavingsInput): SavingsProjection {
  const { asOf, horizonEnd, contribution } = input;
  assertValidDate(asOf, "asOf");
  assertValidDate(horizonEnd, "horizonEnd");
  assertValidDate(contribution.startDate, `contribution ${contribution.id}.startDate`);
  assertMinorUnits(contribution.amountMinor, `contribution ${contribution.id}.amountMinor`);
  if (contribution.amountMinor <= 0) throw new Error(`contribution ${contribution.id}.amountMinor must be positive`);
  if (!Number.isInteger(contribution.day) || contribution.day < 1 || contribution.day > 31) {
    throw new Error(`contribution ${contribution.id}.day must be 1-31`);
  }
  for (const credit of input.credits) {
    assertValidDate(credit.date, "credit.date");
    assertMinorUnits(credit.amountMinor, "credit.amountMinor");
  }

  const { day } = contribution;
  const first = occurrenceOnOrAfter(contribution.startDate, day);
  // Latest occurrence on or before asOf, if the series has started.
  let current: DateString | null = null;
  if (first <= asOf) {
    const upcoming = occurrenceOnOrAfter(asOf, day);
    current = upcoming === asOf ? asOf : previousOccurrence(upcoming, day);
  }

  const dates: DateString[] = [];
  const pastCycles = input.pastCycles ?? 2;
  if (current) {
    let past = current;
    for (let i = 0; i < pastCycles; i += 1) {
      const prev = previousOccurrence(past, day);
      if (prev < first) break;
      dates.unshift(prev);
      past = prev;
    }
    dates.push(current);
  }
  let next = current ? nextOccurrence(current, day) : first;
  while (next <= horizonEnd) {
    dates.push(next);
    next = nextOccurrence(next, day);
  }

  const occurrences: SavingsOccurrence[] = [];
  const events: ForecastEvent[] = [];
  for (const occurrenceDate of dates) {
    // The first occurrence's window does not reach back before the start.
    const opens = addDaysIso(occurrenceDate, -SAVINGS_EARLY_DAYS);
    const from = occurrenceDate === first && contribution.startDate > opens ? contribution.startDate : opens;
    const to = addDaysIso(nextOccurrence(occurrenceDate, day), -SAVINGS_EARLY_DAYS - 1);
    const savedMinor = input.credits
      .filter((credit) => credit.amountMinor > 0 && credit.date >= from && credit.date <= to && credit.date <= asOf)
      .reduce((sum, credit) => sum + credit.amountMinor, 0);
    const remainingMinor = Math.max(0, contribution.amountMinor - savedMinor);

    let status: SavingsOccurrenceStatus;
    if (remainingMinor === 0) status = "SAVED";
    else if (occurrenceDate > asOf) status = "EXPECTED";
    else if (occurrenceDate === current) status = "OWED";
    else status = "MISSED";

    occurrences.push({
      goalId: contribution.id,
      occurrenceDate,
      window: { from, to },
      expectedMinor: contribution.amountMinor,
      savedMinor,
      remainingMinor,
      status,
    });

    if (status === "OWED" || status === "EXPECTED") {
      const logicalKey = savingsLogicalKey(contribution.id, occurrenceDate);
      events.push({
        id: logicalKey,
        logicalKey,
        expectedAt: status === "OWED" ? asOf : occurrenceDate,
        amountMinor: -remainingMinor,
        sourceType: "savings_contribution",
        // Self-imposed and fully under the user's control: as certain as a
        // fixed bill, except an owed one, which is already late.
        confidence: status === "OWED" && occurrenceDate < asOf ? "MEDIUM" : "HIGH",
      });
    }
  }
  return { occurrences, events };
}
