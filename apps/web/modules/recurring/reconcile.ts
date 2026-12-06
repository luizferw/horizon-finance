import "server-only";
import { and, eq, gte, inArray, isNotNull, isNull, lte, ne, or } from "drizzle-orm";
import {
  db,
  recurringOccurrenceSettlements,
  recurringTransactions,
  transactions,
} from "@horizon/db";
import { addDays, LEDGER_STATUSES, todayIso, toIsoDate } from "@horizon/domain";
import {
  DEFAULT_LOOKBACK_DAYS,
  reconcileRecurring,
  type ReconcilableRule,
  type RecurrenceInterval,
  type RecurringReconciliation,
} from "@horizon/forecast";
import { logAudit } from "@/modules/shared/audit";

/** The widest match window any interval uses; facts are loaded this far past each edge. */
const WINDOW_MARGIN_DAYS = 5;

type Executor = Pick<typeof db, "select">;

/**
 * Excludes the recurring job's pending drafts (rows from before PRD R10). Duplicate detection must not
 * treat one as an existing transaction: it is a projection, and matching the
 * bank's row against it would hold the real credit back as a "duplicate".
 */
export function notPendingRecurringDraft() {
  return or(ne(transactions.status, "pending"), isNull(transactions.recurringTransactionId));
}

export interface LoadedReconciliation {
  rules: (ReconcilableRule & { name: string; currencyCode: string; categoryId: string | null })[];
  reconciliation: RecurringReconciliation;
}

/**
 * Reconciles the user's recurring income and expenses with the ledger, read-only.
 *
 * The forecast, the recurring job and the MCP tools all read through here, so
 * the occurrence the forecast drops is exactly the one the job will not draft
 * again and the one the tools report as settled.
 */
export async function loadRecurringReconciliation(
  userId: string,
  asOf: string = todayIso(),
  executor: Executor = db,
): Promise<LoadedReconciliation> {
  // Transfers between own accounts net to zero (R5) and are never projected,
  // so there is nothing for a fact to settle.
  const ruleRows = await executor
    .select()
    .from(recurringTransactions)
    .where(
      and(
        eq(recurringTransactions.userId, userId),
        eq(recurringTransactions.isActive, true),
        ne(recurringTransactions.type, "transfer"),
      ),
    );
  const rules = ruleRows.map((rule) => ({
    id: rule.id,
    name: rule.name,
    currencyCode: rule.currencyCode,
    categoryId: rule.categoryId,
    accountId: rule.accountId,
    amountMinor: rule.amountMinor,
    // Horizon's cadences are a strict subset of the engine's.
    interval: rule.interval as RecurrenceInterval,
    nextRunDate: rule.nextRunDate,
    createdOn: toIsoDate(rule.createdAt),
  }));
  if (rules.length === 0) {
    return { rules, reconciliation: reconcileRecurring({ asOf, rules: [], facts: [] }) };
  }

  const ruleIds = rules.map((rule) => rule.id);
  const accountIds = [...new Set(rules.map((rule) => rule.accountId))];
  const from = addDays(asOf, -(DEFAULT_LOOKBACK_DAYS + WINDOW_MARGIN_DAYS));
  const to = addDays(asOf, WINDOW_MARGIN_DAYS);

  const settlements = await executor
    .select({
      ruleId: recurringOccurrenceSettlements.recurringTransactionId,
      occurrenceDate: recurringOccurrenceSettlements.occurrenceDate,
      transactionId: recurringOccurrenceSettlements.transactionId,
    })
    .from(recurringOccurrenceSettlements)
    .where(
      and(
        eq(recurringOccurrenceSettlements.userId, userId),
        inArray(recurringOccurrenceSettlements.recurringTransactionId, ruleIds),
        gte(recurringOccurrenceSettlements.occurrenceDate, addDays(from, -WINDOW_MARGIN_DAYS)),
      ),
    );

  // A settled fact is loaded by id as well as by date: one dated just outside
  // the window would otherwise read as deleted and its settlement as stale.
  const inWindow = and(gte(transactions.date, from), lte(transactions.date, to));
  const settledIds = settlements.map((settlement) => settlement.transactionId);
  const factRows = await executor
    .select({
      transactionId: transactions.id,
      accountId: transactions.accountId,
      date: transactions.date,
      amountMinor: transactions.amountMinor,
      recurringRuleId: transactions.recurringTransactionId,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        isNull(transactions.deletedAt),
        inArray(transactions.status, [...LEDGER_STATUSES]),
        inArray(transactions.type, ["income", "expense"]),
        inArray(transactions.accountId, accountIds),
        settledIds.length > 0 ? or(inWindow, inArray(transactions.id, settledIds)) : inWindow,
      ),
    );

  const drafts = await executor
    .select({
      transactionId: transactions.id,
      ruleId: transactions.recurringTransactionId,
      date: transactions.date,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        isNull(transactions.deletedAt),
        eq(transactions.status, "pending"),
        inArray(transactions.recurringTransactionId, ruleIds),
        gte(transactions.date, from),
        lte(transactions.date, to),
      ),
    );

  const reconciliation = reconcileRecurring({
    asOf,
    rules,
    facts: factRows,
    settlements,
    drafts: drafts.map((draft) => ({ ...draft, ruleId: draft.ruleId! })),
  });
  return { rules, reconciliation };
}

export interface ReconcileSummary {
  settled: number;
  supersededDrafts: number;
  staleSettlements: number;
  needsReview: number;
}

/**
 * Records what `loadRecurringReconciliation` found, idempotently.
 *
 * - New settlements are inserted against two unique indexes, so a second run —
 *   or a concurrent one — inserts nothing.
 * - A settlement whose transaction no longer counts is removed, so the
 *   occurrence becomes owed again rather than settled by nothing.
 * - A pending draft the job made for an occurrence the bank already settled is
 *   rejected and pointed at that fact. It is a projection, not money, and
 *   leaving it pending would show the salary twice. It stays on record and can
 *   be restored from the transaction detail.
 *
 * Session-free: called from the recurring job and the Open Finance and CSV
 * import paths with an explicit `userId`.
 */
export async function reconcileRecurringCore(userId: string, asOf: string = todayIso()): Promise<ReconcileSummary> {
  const summary = await db.transaction(async (trx) => {
    const { reconciliation } = await loadRecurringReconciliation(userId, asOf, trx);

    for (const stale of reconciliation.staleSettlements) {
      await trx
        .delete(recurringOccurrenceSettlements)
        .where(
          and(
            eq(recurringOccurrenceSettlements.userId, userId),
            eq(recurringOccurrenceSettlements.recurringTransactionId, stale.ruleId),
            eq(recurringOccurrenceSettlements.occurrenceDate, stale.occurrenceDate),
            eq(recurringOccurrenceSettlements.transactionId, stale.transactionId),
          ),
        );
    }

    let settled = 0;
    for (const settlement of reconciliation.newSettlements) {
      const method = reconciliation.occurrences.find(
        (item) => item.ruleId === settlement.ruleId && item.occurrenceDate === settlement.occurrenceDate,
      )!.settledBy!.method;
      const inserted = await trx
        .insert(recurringOccurrenceSettlements)
        .values({
          userId,
          recurringTransactionId: settlement.ruleId,
          occurrenceDate: settlement.occurrenceDate,
          transactionId: settlement.transactionId,
          method: method === "explicit_link" ? "explicit_link" : "auto",
        })
        .onConflictDoNothing()
        .returning({ id: recurringOccurrenceSettlements.id });
      settled += inserted.length;
    }

    let superseded = 0;
    for (const draft of reconciliation.supersededDrafts) {
      const updated = await trx
        .update(transactions)
        .set({ status: "rejected", suspectedDuplicateOfId: draft.settledByTransactionId })
        .where(
          and(
            eq(transactions.id, draft.transactionId),
            eq(transactions.userId, userId),
            // Only an untouched draft: anything a person has acted on is theirs.
            eq(transactions.status, "pending"),
            isNotNull(transactions.recurringTransactionId),
          ),
        )
        .returning({ id: transactions.id });
      superseded += updated.length;
    }

    return {
      settled,
      supersededDrafts: superseded,
      staleSettlements: reconciliation.staleSettlements.length,
      needsReview: reconciliation.occurrences.filter((occurrence) => occurrence.status === "NEEDS_REVIEW").length,
      superseded: reconciliation.supersededDrafts,
    };
  });

  if (summary.settled > 0 || summary.supersededDrafts > 0 || summary.staleSettlements > 0) {
    await logAudit({
      userId,
      action: "recurring.reconciled",
      entityType: "recurring_transaction",
      data: {
        settled: summary.settled,
        supersededDrafts: summary.superseded.map((draft) => ({
          transactionId: draft.transactionId,
          occurrenceDate: draft.occurrenceDate,
          settledByTransactionId: draft.settledByTransactionId,
        })),
        staleSettlements: summary.staleSettlements,
      },
    });
  }

  return {
    settled: summary.settled,
    supersededDrafts: summary.supersededDrafts,
    staleSettlements: summary.staleSettlements,
    needsReview: summary.needsReview,
  };
}

/** Whether a fact already accounts for this occurrence, or several might and a person must choose. */
export function occurrenceIsAccounted(reconciliation: RecurringReconciliation, ruleId: string, date: string): boolean {
  return reconciliation.occurrences.some(
    (occurrence) =>
      occurrence.ruleId === ruleId &&
      occurrence.occurrenceDate === date &&
      (occurrence.status === "SETTLED" || occurrence.status === "NEEDS_REVIEW"),
  );
}
