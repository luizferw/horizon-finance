import "server-only";
import { and, eq, gte, inArray, isNotNull, isNull, lte, or } from "drizzle-orm";
import { accounts, db, savingsGoals, transactions } from "@horizon/db";
import { addDays } from "@horizon/domain";
import {
  projectSavingsContribution,
  type ForecastEvent,
  type SavingsOccurrence,
} from "@horizon/forecast";
import { LEDGER_STATUSES } from "@/modules/transactions/queries";

export interface GoalSavingsPlan {
  goalId: string;
  goalName: string;
  accountId: string | null;
  accountName: string | null;
  monthlyContributionMinor: number;
  contributionDay: number;
  currencyCode: string;
  /**
   * Why the contribution is not in the forecast, or null when it is. A
   * contribution into an account that is not a savings account would be a
   * transfer between two spendable accounts and change nothing, so it is held
   * back and said so rather than projected.
   */
  blocker: "no_account" | "account_not_savings" | "account_archived" | "other_currency" | null;
  occurrences: SavingsOccurrence[];
  events: ForecastEvent[];
}

/** How far back credits are read: the two reported past cycles and their windows. */
const CREDIT_LOOKBACK_DAYS = 100;

/**
 * Every goal with a monthly "pay yourself first" contribution, projected by
 * `projectSavingsContribution`: what each cycle expected, what reached the
 * savings account inside its window (ledger rows only: income and transfers
 * into the account), and the outflow events the cash forecast still owes.
 */
export async function loadSavingsPlans(
  userId: string,
  asOf: string,
  horizonEnd: string,
  defaultCurrency: string,
): Promise<GoalSavingsPlan[]> {
  const goals = await db
    .select({
      goal: savingsGoals,
      account: { id: accounts.id, name: accounts.name, isSavings: accounts.isSavings, isArchived: accounts.isArchived },
    })
    .from(savingsGoals)
    .leftJoin(accounts, and(eq(accounts.id, savingsGoals.accountId), eq(accounts.userId, userId)))
    .where(and(eq(savingsGoals.userId, userId), isNotNull(savingsGoals.monthlyContributionMinor)));
  if (goals.length === 0) return [];

  const accountIds = [...new Set(goals.map((row) => row.account?.id).filter((id): id is string => !!id))];
  const rows = accountIds.length
    ? await db
        .select({
          accountId: transactions.accountId,
          transferAccountId: transactions.transferAccountId,
          type: transactions.type,
          date: transactions.date,
          amountMinor: transactions.amountMinor,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            isNull(transactions.deletedAt),
            inArray(transactions.status, [...LEDGER_STATUSES]),
            gte(transactions.date, addDays(asOf, -CREDIT_LOOKBACK_DAYS)),
            lte(transactions.date, asOf),
            or(inArray(transactions.accountId, accountIds), inArray(transactions.transferAccountId, accountIds)),
          ),
        )
    : [];

  // Money arriving in each account: its own income rows, and transfers whose
  // destination it is (stored negative, from the source's side).
  const creditsFor = (accountId: string) =>
    rows.flatMap((row) => {
      if (row.accountId === accountId && row.type === "income" && row.amountMinor > 0) {
        return [{ date: row.date, amountMinor: row.amountMinor }];
      }
      if (row.transferAccountId === accountId && row.type === "transfer") {
        return [{ date: row.date, amountMinor: Math.abs(row.amountMinor) }];
      }
      return [];
    });

  return goals.map(({ goal, account }) => {
    const base = {
      goalId: goal.id,
      goalName: goal.name,
      accountId: account?.id ?? null,
      accountName: account?.name ?? null,
      monthlyContributionMinor: goal.monthlyContributionMinor!,
      contributionDay: goal.contributionDay!,
      currencyCode: goal.currencyCode,
    };
    const blocker: GoalSavingsPlan["blocker"] = !account
      ? "no_account"
      : account.isArchived
        ? "account_archived"
        : !account.isSavings
          ? "account_not_savings"
          : goal.currencyCode !== defaultCurrency
            ? "other_currency"
            : null;
    if (blocker) return { ...base, blocker, occurrences: [], events: [] };
    const projection = projectSavingsContribution({
      asOf,
      horizonEnd,
      contribution: {
        id: goal.id,
        amountMinor: goal.monthlyContributionMinor!,
        day: goal.contributionDay!,
        startDate: goal.contributionStartDate!,
      },
      credits: creditsFor(account!.id),
    });
    return { ...base, blocker, ...projection };
  });
}
