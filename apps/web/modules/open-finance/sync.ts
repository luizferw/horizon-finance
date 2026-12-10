import "server-only";
import { and, between, eq, exists, inArray, isNotNull, isNull, lt, lte, or, sql, type SQL } from "drizzle-orm";
import {
  accounts,
  balanceSnapshots,
  categories,
  db,
  openFinanceAccountLinks,
  openFinanceCardPayments,
  openFinanceConnections,
  creditCards,
  installments,
  openFinanceSyncRuns,
  transactionMetadata,
  transactionSplits,
  transactions,
  type OpenFinanceSyncStats,
} from "@horizon/db";
import {
  accountKindOf,
  brazilianCalendarDay,
  CARD_PAYMENT_PROVIDER_CATEGORY,
  matchCardPayments,
  matchSelfTransfers,
  isSameOwnerCategory,
  looksLikeCardCreditPayment,
  providerCategoryName,
  TRANSFER_CATEGORY_NAME,
  normalizeAccount,
  normalizeBill,
  normalizeTransaction,
  PluggyError,
  type NormalizedAccount,
  type NormalizedBill,
  type CardPaymentLeg,
  type SelfTransferLeg,
  type NormalizedTransaction,
  type PluggyClient,
  type PluggyItem,
} from "@horizon/open-finance";
import { computeImportHash, findDuplicate } from "@horizon/domain";
import { recomputeAccountBalances } from "@/modules/accounts/queries";
import { runRulesOnTransactions } from "@/modules/rules/engine";
import { logAudit } from "@/modules/shared/audit";
import { notPendingRecurringDraft, reconcileRecurringCore } from "@/modules/recurring/reconcile";
import { env } from "@/lib/env";
import { getPluggyClient, normalizeContext } from "./provider";
import { resolveAccountLink } from "./link";
import {
  ensureCreditCard,
  flagUnreconciledCycles,
  reconcileCycleDays,
  cardPaymentsOf,
  registerSyncedPurchase,
  repairInstallmentPlans,
  syncBills,
} from "./cards";
import type { Trx } from "./types";
import type { SyncTrigger } from "./validators";

/** A run still marked `running` after this long crashed; another may claim it. */
const STALE_CLAIM_MINUTES = 30;

/** Item states where there is nothing to fetch and the user has to act. */
const BLOCKING_ITEM_STATUSES = new Set([
  "LOGIN_ERROR",
  "WAITING_USER_INPUT",
  "WAITING_USER_ACTION",
  "OUTDATED_CREDENTIALS",
]);

export interface SyncCounts {
  seen: number;
  created: number;
  updated: number;
  duplicates: number;
  needsReview: number;
  skipped: number;
}

export interface SyncRunSummary {
  runId: string | null;
  connectionId: string;
  status: "ok" | "partial" | "error" | "skipped";
  counts: SyncCounts;
  message: string | null;
}

export interface SyncOptions {
  trigger: SyncTrigger;
  /** Injected by tests. Production resolves the client from the environment. */
  client?: PluggyClient;
  now?: () => Date;
}

function emptyCounts(): SyncCounts {
  return { seen: 0, created: 0, updated: 0, duplicates: 0, needsReview: 0, skipped: 0 };
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDaysIso(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return isoDay(date);
}

/**
 * Sync one connection.
 *
 * Session-free by design: the scheduled job has no HTTP session, and the server
 * action passes the user id it already resolved. Nothing here reads a session or
 * revalidates a path — that belongs to `mutations.ts`.
 */
export async function syncConnection(
  userId: string,
  connectionId: string,
  options: SyncOptions,
): Promise<SyncRunSummary> {
  const now = options.now ?? (() => new Date());
  const client = options.client ?? getPluggyClient();
  const counts = emptyCounts();

  if (!client) {
    return {
      runId: null,
      connectionId,
      status: "skipped",
      counts,
      message: "Open Finance is switched off on this installation (PLUGGY_ENABLED=false).",
    };
  }

  const connection = await db.query.openFinanceConnections.findFirst({
    where: and(
      eq(openFinanceConnections.id, connectionId),
      eq(openFinanceConnections.userId, userId),
    ),
  });
  if (!connection) {
    return { runId: null, connectionId, status: "error", counts, message: "Connection not found." };
  }

  // Claim the connection so a manual sync and the scheduled job cannot both walk
  // the same accounts. The stale escape stops a crashed run wedging it forever.
  const staleBefore = new Date(now().getTime() - STALE_CLAIM_MINUTES * 60_000);
  const [claimed] = await db
    .update(openFinanceConnections)
    .set({ lastSyncStatus: "running" })
    .where(
      and(
        eq(openFinanceConnections.id, connectionId),
        eq(openFinanceConnections.userId, userId),
        or(
          sql`${openFinanceConnections.lastSyncStatus} IS DISTINCT FROM 'running'`,
          lt(openFinanceConnections.lastSyncedAt, staleBefore),
          isNull(openFinanceConnections.lastSyncedAt),
        ),
      ),
    )
    .returning({ id: openFinanceConnections.id });

  if (!claimed) {
    return {
      runId: null,
      connectionId,
      status: "skipped",
      counts,
      message: "A sync of this connection is already running.",
    };
  }

  const [run] = await db
    .insert(openFinanceSyncRuns)
    .values({
      userId,
      connectionId,
      trigger: options.trigger,
      institution: connection.connectorName,
      startedAt: now(),
    })
    .returning({ id: openFinanceSyncRuns.id });
  const runId = run!.id;

  const stats: OpenFinanceSyncStats = {};
  let status: SyncRunSummary["status"] = "ok";
  let message: string | null = null;
  const createdIds: string[] = [];

  try {
    const item = await client.getItem(connection.itemId);
    await db
      .update(openFinanceConnections)
      .set({
        status: item.status ?? "unknown",
        executionStatus: item.executionStatus,
        connectorId: item.connector?.id ?? connection.connectorId,
        connectorName: item.connector?.name ?? connection.connectorName,
        connectorImageUrl: item.connector?.imageUrl ?? connection.connectorImageUrl,
        providerLastUpdatedAt: item.lastUpdatedAt ? new Date(item.lastUpdatedAt) : null,
        consentExpiresAt: item.consentExpiresAt ? new Date(item.consentExpiresAt) : null,
      })
      .where(eq(openFinanceConnections.id, connectionId));

    const blocked = blockingReason(item, now());
    if (blocked) {
      // Nothing is written to the ledger in this state. Empty data endpoints on a
      // revoked consent would otherwise read as "everything was deleted".
      throw new SyncBlocked(blocked);
    }

    const observedAt = brazilianCalendarDay(
      item.lastUpdatedAt ?? now().toISOString(),
      env().PLUGGY_TIMEZONE_OFFSET_MINUTES,
    );

    const providerAccounts = await client.listAccounts(connection.itemId);
    const context = normalizeContext();
    const touched: string[] = [];

    for (const raw of providerAccounts) {
      const incoming = normalizeAccount(raw, context);
      const kind = accountKindOf(raw);

      const resolved = await db.transaction((trx) =>
        resolveAccountLink(trx, userId, connection, incoming),
      );
      if (resolved.needsReview) counts.needsReview += 1;
      if (!resolved.accountId) {
        counts.skipped += 1;
        stats.unsupportedAccounts = (stats.unsupportedAccounts ?? 0) + 1;
        continue;
      }

      try {
        const accountCounts = await syncAccount({
          client,
          userId,
          accountId: resolved.accountId,
          linkId: resolved.linkId,
          providerAccountId: incoming.externalId,
          kind,
          account: incoming,
          providerBalanceMinor: incoming.balanceMinor,
          observedAt,
          now: now(),
          stats,
          createdIds,
        });
        mergeCounts(counts, accountCounts);
        touched.push(resolved.accountId);
      } catch (error) {
        status = "partial";
        stats.failedAccounts = [
          ...(stats.failedAccounts ?? []),
          { providerAccountId: incoming.externalId, error: errorName(error) },
        ];
      }
    }

    // Heals what an older sync left in the installment ledger — one purchase
    // split across several plans, parcels booked but never linked — so the
    // forecast stops counting future parcels more than once (PRD R3). It is
    // idempotent and cheap when there is nothing to heal, so it simply runs
    // every time rather than once as a migration that could miss a late case.
    const repaired = await db.transaction((trx) => repairInstallmentPlans(trx, userId));
    if (repaired.plansMerged > 0) stats.installmentPlansMerged = repaired.plansMerged;
    if (repaired.parcelsLinked > 0) stats.installmentParcelsLinked = repaired.parcelsLinked;
    if (repaired.zeroCyclesSettled > 0) stats.zeroCyclesSettled = repaired.zeroCyclesSettled;

    // Pairing runs after every account of this connection has landed, and looks
    // across all of them: the card and the account that pays its bill are
    // frequently at different institutions, so the two legs arrive from
    // different connections and often on different days.
    const paired = await pairCardPayments(userId);
    counts.needsReview += paired.ambiguous;
    if (paired.matched > 0) stats.cardPaymentsPaired = paired.matched;

    // What pairing could not explain is a credit of the card's own — a refund,
    // a bill paid from an account Horizon does not see — and is booked on it.
    const credits = await bookUnmatchedCardCredits(userId, isoDay(now()));
    if (credits.booked > 0) stats.cardCreditsBooked = credits.booked;

    // Bank-to-bank pairing runs after the card pass, for the same reason and on
    // the same footing: a movement between two of the user's own accounts is one
    // event stored twice, and until the pair is recognised it inflates both
    // income and spending (PRD R5). Card payments go first so a bill settlement
    // is already a transfer and cannot be mistaken here for an ordinary debit.
    const selfPaired = await pairSelfTransfers(userId);
    counts.needsReview += selfPaired.ambiguous;
    if (selfPaired.matched > 0) stats.selfTransfersPaired = selfPaired.matched;

    // Balances are recomputed last, and after pairing on purpose: a payment that
    // has just become a transfer credits the card, and computing before it would
    // leave the card short by exactly the amount that was paid.
    const toRecompute = [
      ...new Set([
        ...touched,
        ...paired.touchedAccountIds,
        ...selfPaired.touchedAccountIds,
        ...credits.touchedAccountIds,
      ]),
    ];
    if (toRecompute.length > 0) await recomputeAccountBalances(toRecompute);

    // Last of all, because everything above changes what the ledger contains.
    const anchored = await reconcileDerivedOpeningBalances(userId, connectionId);
    if (anchored.corrections.length > 0) stats.openingBalanceCorrections = anchored.corrections;
    if (anchored.gaps.length > 0) stats.balanceGaps = anchored.gaps;

    // After pairing: a credit that turned out to be a transfer from another own
    // account must not settle a salary. Balances are untouched — what it retires
    // is the job's pending draft, which never counted.
    const recurring = await reconcileRecurringCore(userId);
    counts.needsReview += recurring.needsReview;
    if (recurring.settled > 0) stats.recurringOccurrencesSettled = recurring.settled;
    if (recurring.supersededDrafts > 0) stats.recurringDraftsSuperseded = recurring.supersededDrafts;
  } catch (error) {
    status = "error";
    message = failureMessage(error);
  }

  await db
    .update(openFinanceSyncRuns)
    .set({
      completedAt: now(),
      status,
      recordsSeen: counts.seen,
      recordsCreated: counts.created,
      recordsUpdated: counts.updated,
      duplicates: counts.duplicates,
      needsReview: counts.needsReview,
      skipped: counts.skipped,
      error: message,
      stats,
    })
    .where(eq(openFinanceSyncRuns.id, runId));

  await db
    .update(openFinanceConnections)
    .set({ lastSyncedAt: now(), lastSyncStatus: status, lastSyncError: message })
    .where(eq(openFinanceConnections.id, connectionId));

  // Rules run outside every write transaction, exactly as commitImport does, so
  // a slow rule cannot hold a lock on the ledger.
  if (createdIds.length > 0) {
    await runRulesOnTransactions(userId, createdIds, "import");
  }

  await logAudit({
    userId,
    action: "open_finance.synced",
    entityType: "open_finance_connection",
    entityId: connectionId,
    data: { status, trigger: options.trigger, ...counts },
  });

  return { runId, connectionId, status, counts, message };
}

/** What to show the user, without leaking a provider message into the UI. */
function failureMessage(error: unknown): string {
  if (error instanceof SyncBlocked) return error.message;
  if (error instanceof PluggyError) {
    return `Pluggy answered ${error.status} (${error.code}).`;
  }
  return "The sync failed.";
}

class SyncBlocked extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SyncBlocked";
  }
}

/**
 * Why this item cannot be synced right now, in words the user can act on.
 *
 * Every remedy happens at meu.pluggy.ai, never here: Horizon has no consent flow
 * and never sends credentials.
 */
function blockingReason(item: PluggyItem, now: Date): string | null {
  const status = item.status?.toUpperCase() ?? "";
  if (BLOCKING_ITEM_STATUSES.has(status)) {
    return "This connection has to be re-established at meu.pluggy.ai before it can sync again.";
  }
  if (item.consentExpiresAt && new Date(item.consentExpiresAt) <= now) {
    return "The consent has expired. Renew the connection at meu.pluggy.ai.";
  }
  if (status === "UPDATING" || status === "CREATING") {
    return "Pluggy is still updating this connection. Try again in a few minutes.";
  }
  return null;
}

/**
 * What to record about a failure.
 *
 * The name alone is what `system_jobs` stores, and it proved useless here: every
 * account failed as "PluggyError" and finding out why took a round trip to the
 * API. The status and Pluggy's own error code are safe to keep — they describe
 * the request, not the account holder — while the message still never lands in
 * the database.
 */
function errorName(error: unknown): string {
  if (error instanceof PluggyError) return `PluggyError(${error.status}/${error.code})`;
  return error instanceof Error ? error.name : "UnknownError";
}

function mergeCounts(into: SyncCounts, from: SyncCounts): void {
  into.seen += from.seen;
  into.created += from.created;
  into.updated += from.updated;
  into.duplicates += from.duplicates;
  into.needsReview += from.needsReview;
  into.skipped += from.skipped;
}

interface SyncAccountArgs {
  client: PluggyClient;
  userId: string;
  accountId: string;
  linkId: string;
  providerAccountId: string;
  kind: "bank" | "credit";
  account: NormalizedAccount;
  providerBalanceMinor: number;
  observedAt: string;
  now: Date;
  stats: OpenFinanceSyncStats;
  createdIds: string[];
}

/** Fetch, normalize and store one account's transactions, then its balance. */
async function syncAccount(args: SyncAccountArgs): Promise<SyncCounts> {
  const counts = emptyCounts();
  const context = normalizeContext();
  const config = env();

  const today = isoDay(args.now);
  // The whole window, every run. Re-reading only the last few days let the
  // ledger drift from the bank without anyone seeing it: Pluggy re-keys card
  // parcels, withdraws charges and adds late fees weeks after the fact, and
  // none of that was ever read again. Mirroring the full window is what makes
  // the ledger add up to the bank's balance (see `removeVanishedRows`).
  const from = addDaysIso(today, -config.PLUGGY_BACKFILL_DAYS);

  const raw = await args.client.listTransactions(args.providerAccountId, {
    dateFrom: from,
    dateTo: today,
  });
  counts.seen = raw.length;

  // Bills are only fetched for cards, and only from connectors that carry the
  // product. An institution that does not publish them simply returns nothing,
  // which is not an error — the ledger-derived cycles still cover that card.
  let bills: NormalizedBill[] = [];
  if (args.kind === "credit") {
    try {
      const rawBills = await args.client.listBills(args.providerAccountId);
      bills = rawBills.map((bill) => normalizeBill(bill, context));
    } catch {
      bills = [];
    }
  }

  const rows: NormalizedTransaction[] = [];
  const paymentLegs: {
    providerTransactionId: string;
    paidAt: string;
    amountMinor: number;
    description: string | null;
  }[] = [];
  const cardCredits: {
    billExternalId?: string | null;
    amountMinor: number;
    description?: string | null;
    date?: string;
  }[] = [];
  for (const entry of raw) {
    const normalized = normalizeTransaction(entry, args.kind, context, args.account.currencyCode);
    if (normalized.kind === "skipped") {
      counts.skipped += 1;
      if (normalized.reason === "card_payment_leg") {
        args.stats.skippedCardPayments = (args.stats.skippedCardPayments ?? 0) + 1;
        paymentLegs.push({
          providerTransactionId: normalized.externalId,
          paidAt: normalized.date,
          amountMinor: normalized.amountMinor,
          description: normalized.description ?? null,
        });
        cardCredits.push(normalized);
      } else {
        args.stats.skippedZeroAmount = (args.stats.skippedZeroAmount ?? 0) + 1;
      }
      continue;
    }
    rows.push(normalized);
  }

  // Loaded once: the provider's category is a name here, and resolving it per
  // row would be a query per transaction.
  const categoryIds = new Map(
    (await db
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(eq(categories.userId, args.userId))).map((row) => [row.name, row.id]),
  );

  await db.transaction(async (trx) => {
    const existing = await loadExistingWindow(trx, args.accountId, rows);
    const suppressedExternalIds = await loadSuppressedExternalIds(trx, args.accountId, rows);
    const knownExternalIds = new Set(
      existing.map((row) => row.externalId).filter((id): id is string => id !== null),
    );
    // Only a row without a provider id can duplicate a provider row. Since PRD
    // R10 the sync is the only writer, so two provider rows with different ids
    // are two real movements (two identical coffees), never one stored twice.
    // What is left are rows typed by hand or imported from a CSV before R10.
    // Each one is consumed at most once, so it cannot absorb two provider rows.
    const legacyCandidates = existing.filter(
      (row) =>
        row.externalId === null &&
        row.status !== "rejected" &&
        LEGACY_DUPLICATE_TYPES.has(row.type),
    );
    const touchedAccountIds = new Set([args.accountId]);

    for (const row of rows) {
      // A row that was deleted stays deleted. Re-inserting it would resurrect
      // what someone threw out and would undo every self-transfer pairing on the
      // next run.
      if (suppressedExternalIds.has(row.externalId)) {
        counts.skipped += 1;
        continue;
      }

      const isNew = !knownExternalIds.has(row.externalId);
      const importHash = computeImportHash({
        accountId: args.accountId,
        date: row.date,
        amountMinor: row.amountMinor,
        description: row.description,
      });

      // A provider row the bank has not sent before may be a movement someone
      // already recorded by hand. The bank's row wins (R10): it is written as
      // usual and the legacy row is retired below, rather than holding the
      // bank's row for a review that no longer exists (§26).
      let superseded: (typeof legacyCandidates)[number] | null = null;
      if (isNew && legacyCandidates.length > 0) {
        const duplicate = findDuplicate(
          args.accountId,
          {
            date: row.date,
            amountMinor: row.amountMinor,
            description: row.description,
            externalId: row.externalId,
          },
          legacyCandidates,
        );
        if (duplicate) {
          const index = legacyCandidates.findIndex((c) => c.id === duplicate.transactionId);
          superseded = legacyCandidates[index] ?? null;
          if (index >= 0) legacyCandidates.splice(index, 1);
        }
      }

      const providerCategoryId = resolveCategoryId(row, args.kind, categoryIds, args.stats);
      const [written] = await trx
        .insert(transactions)
        .values({
          userId: args.userId,
          accountId: args.accountId,
          type: row.type,
          status: row.status,
          date: row.date,
          amountMinor: row.amountMinor,
          currencyCode: row.currencyCode,
          description: row.description,
          rawDescription: row.rawDescription ?? row.description,
          merchant: row.merchant,
          externalId: row.externalId,
          importHash,
          // The category someone gave the legacy row is human work, and it
          // outranks the provider's guess. Rules still run on the new row.
          categoryId: superseded?.categoryId ?? providerCategoryId,
        })
        .onConflictDoUpdate({
          target: [transactions.accountId, transactions.externalId],
          targetWhere: sql`external_id IS NOT NULL AND deleted_at IS NULL`,
          // The bank is the source of truth for the rows it sent (R10): amount,
          // date and status follow it on every re-read, whatever the row's
          // status. That is how a pending authorization settles (R3).
          set: {
            amountMinor: row.amountMinor,
            date: row.date,
            status: row.status,
            description: keepRenamed("description", PROVIDER_DESCRIPTION_KEY),
            merchant: keepRenamed("merchant", PROVIDER_MERCHANT_KEY),
            updatedAt: new Date(),
            // categoryId is deliberately absent. Re-reading a window must never
            // undo a category a rule or a person set afterwards. rawDescription
            // is absent too: it is what the bank first sent, never rewritten.
          },
          // A row someone excluded stays excluded. Letting the provider write
          // to it would put it back in the ledger on the next sync.
          setWhere: sql`${transactions.status} <> 'rejected'`,
        })
        .returning({ id: transactions.id, transferAccountId: transactions.transferAccountId });

      if (!written) {
        // The row exists and was excluded, so the upsert was declined.
        continue;
      }
      if (written.transferAccountId) touchedAccountIds.add(written.transferAccountId);

      if (isNew) {
        counts.created += 1;
        args.createdIds.push(written.id);
        await trx
          .insert(transactionSplits)
          .values({ transactionId: written.id, amountMinor: row.amountMinor, sortOrder: 0 })
          .onConflictDoNothing();
      } else {
        counts.updated += 1;
      }

      if (superseded) {
        await retireLegacyDuplicate(trx, superseded.id, written.id);
        if (superseded.transferAccountId) touchedAccountIds.add(superseded.transferAccountId);
        counts.duplicates += 1;
        args.stats.legacyDuplicatesRejected = (args.stats.legacyDuplicatesRejected ?? 0) + 1;
      }

      await writeProviderMetadata(trx, written.id, row);
    }

    const vanished = await removeVanishedRows(trx, {
      accountId: args.accountId,
      fetchedIds: new Set(raw.map((entry) => entry.id)),
      from,
      today,
    });
    if (vanished.removed > 0) {
      args.stats.vanishedRemoved = (args.stats.vanishedRemoved ?? 0) + vanished.removed;
      for (const id of vanished.touchedAccountIds) touchedAccountIds.add(id);
    }
    if (vanished.held > 0) {
      args.stats.vanishedHeld = (args.stats.vanishedHeld ?? 0) + vanished.held;
      counts.needsReview += vanished.held;
    }

    if (args.kind === "credit") {
      // The payment legs are remembered rather than booked. They are not
      // expenses of the card (PRD R4); they are the evidence that lets the
      // paying account's outflow be recognised as a transfer.
      if (paymentLegs.length > 0) {
        await trx
          .insert(openFinanceCardPayments)
          .values(
            paymentLegs.map((leg) => ({
              userId: args.userId,
              accountLinkId: args.linkId,
              accountId: args.accountId,
              ...leg,
            })),
          )
          .onConflictDoUpdate({
            target: [
              openFinanceCardPayments.accountLinkId,
              openFinanceCardPayments.providerTransactionId,
            ],
            // The bank may correct a credit's date or amount; the pairing and
            // the booking read these.
            set: {
              paidAt: sql`excluded.paid_at`,
              amountMinor: sql`excluded.amount_minor`,
              description: sql`excluded.description`,
              updatedAt: new Date(),
            },
          });
      }
      await removeVanishedCardCredits(trx, {
        linkId: args.linkId,
        fetchedIds: new Set(raw.map((entry) => entry.id)),
        from,
        today,
      });
      mergeCounts(counts, await syncCardSide(trx, args, bills, rows, cardCredits));
    }

    await recomputeAccountBalances([...touchedAccountIds], trx);

    await trx
      .update(openFinanceAccountLinks)
      .set({
        syncedThrough: today,
        lastTransactionSyncedAt: args.now,
        providerBalanceMinor: args.providerBalanceMinor,
        providerBalanceObservedAt: args.now,
      })
      .where(eq(openFinanceAccountLinks.id, args.linkId));

    await trx
      .insert(balanceSnapshots)
      .values({
        userId: args.userId,
        accountId: args.accountId,
        amountMinor: args.providerBalanceMinor,
        // The provider's own timestamp, not ours. Reporting the sync time as the
        // observation time would claim a freshness the data does not have (R8).
        observedAt: args.observedAt,
        source: "pluggy",
      })
      .onConflictDoUpdate({
        target: [balanceSnapshots.accountId, balanceSnapshots.observedAt],
        set: { amountMinor: args.providerBalanceMinor, source: "pluggy" },
      });
  });

  return counts;
}

/**
 * The credit-card half of a sync: the card profile, its bills, its purchases and
 * its installment plans.
 *
 * A bill written with `confirmedTotalMinor` is what lifts the statement's
 * confidence from HIGH to CONFIRMED inside `projectStatements` — no change to
 * the forecast package is needed for that, which is exactly what PRD §51 asks
 * for.
 */
async function syncCardSide(
  trx: Trx,
  args: SyncAccountArgs,
  bills: readonly NormalizedBill[],
  rows: readonly NormalizedTransaction[],
  credits: readonly {
    billExternalId?: string | null;
    amountMinor: number;
    description?: string | null;
    date?: string;
  }[] = [],
): Promise<SyncCounts> {
  const counts = emptyCounts();

  const { creditCardId } = await ensureCreditCard(
    trx,
    args.userId,
    args.accountId,
    args.account,
    bills,
  );
  if (!creditCardId) {
    // Without a closing and a due day every installment date would be a guess,
    // so the card profile is not created and the gap is surfaced instead.
    counts.needsReview += 1;
    return counts;
  }

  const stored = await trx.query.creditCards.findFirst({
    where: eq(creditCards.id, creditCardId),
  });
  if (!stored) return counts;
  // Before anything keys a cycle or dates a parcel: the published bills decide
  // the card's closing and due days, not the configuration captured once at
  // creation (see `reconcileCycleDays`).
  const days = await reconcileCycleDays(trx, stored, bills);
  const card = { ...stored, defaultClosingDay: days.closingDay, defaultDueDay: days.dueDay };

  await trx
    .update(openFinanceAccountLinks)
    .set({ creditCardId })
    .where(eq(openFinanceAccountLinks.id, args.linkId));

  await syncBills(
    trx,
    creditCardId,
    card.defaultClosingDay,
    card.defaultDueDay,
    bills,
    isoDay(args.now),
    [
      ...cardPaymentsOf(credits),
      // Credits read by earlier syncs, beyond today's window: a bill a year
      // old was paid by them.
      ...(
        await trx
          .select({ date: openFinanceCardPayments.paidAt, amountMinor: openFinanceCardPayments.amountMinor })
          .from(openFinanceCardPayments)
          .where(eq(openFinanceCardPayments.accountId, args.accountId))
      ),
    ],
  );

  // Oldest first, so parcel 1 is always seen before parcel 2. The provider
  // returns newest first, and in that order a later parcel creates the plan and
  // the earlier one cannot join it — every purchase then becomes several
  // overlapping plans, each projecting its own tail (PRD R3).
  for (const row of [...rows].sort((left, right) => left.date.localeCompare(right.date))) {
    const [stored] = await trx
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        and(
          eq(transactions.accountId, args.accountId),
          eq(transactions.externalId, row.externalId),
          isNull(transactions.deletedAt),
        ),
      );
    if (!stored) continue;
    await registerSyncedPurchase(trx, {
      creditCardId,
      closingDay: card.defaultClosingDay,
      dueDay: card.defaultDueDay,
      transactionId: stored.id,
      row,
    });
  }

  counts.needsReview += await flagUnreconciledCycles(
    trx,
    creditCardId,
    card.defaultClosingDay,
    card.defaultDueDay,
    bills,
    rows,
    credits,
  );

  return counts;
}

/**
 * Anchor an auto-created account's opening balance on the bank, once; after
 * that, only measure how far the ledger is from it.
 *
 * These accounts start empty and receive at most twelve months of history, so
 * the sum of what arrived is never the balance — the years before the window
 * are. That difference belongs in the opening balance, which is exactly what
 * that column means. It is solved the first time an account syncs (or again
 * after `opening_balance_derived_at` is cleared, as a migration does when the
 * sync learns something that changes the ledger wholesale).
 *
 * It used to be re-solved on every sync. That kept the balance right and hid
 * every error: a lost charge, a duplicated parcel or a credit the sync threw
 * away all went silently into the opening balance, and spending reports kept
 * counting the wrong thing. Now the sync mirrors the bank's whole window, so
 * the ledger is expected to add up by itself, and what it does not explain is
 * reported as a gap (`balanceGaps`, the statement check) instead of absorbed.
 *
 * A card's balance includes the parcels still to come, as the bank's does
 * (`recomputeAccountBalances`), so the anchor is taken on that same figure.
 *
 * It never runs on an account the user already owned: rewriting someone's own
 * opening balance would silently rewrite their history.
 */
async function reconcileDerivedOpeningBalances(userId: string, connectionId: string): Promise<{
  corrections: { accountId: string; correctionMinor: number }[];
  gaps: { accountId: string; gapMinor: number }[];
}> {
  const links = await db
    .select({
      accountId: openFinanceAccountLinks.accountId,
      linkId: openFinanceAccountLinks.id,
      providerBalanceMinor: openFinanceAccountLinks.providerBalanceMinor,
      derivedAt: openFinanceAccountLinks.openingBalanceDerivedAt,
    })
    .from(openFinanceAccountLinks)
    .where(
      and(
        eq(openFinanceAccountLinks.userId, userId),
        // Only what this run just read: another connection's accounts may not
        // be mirrored yet, and anchoring them now would bake that in.
        eq(openFinanceAccountLinks.connectionId, connectionId),
        eq(openFinanceAccountLinks.linkMode, "auto_created"),
        isNotNull(openFinanceAccountLinks.accountId),
        isNotNull(openFinanceAccountLinks.providerBalanceMinor),
      ),
    );

  const corrections: { accountId: string; correctionMinor: number }[] = [];
  const gaps: { accountId: string; gapMinor: number }[] = [];

  for (const link of links) {
    const accountId = link.accountId!;
    const [account] = await db
      .select({
        currentBalanceMinor: accounts.currentBalanceMinor,
        openingBalanceMinor: accounts.openingBalanceMinor,
        openingBalanceDate: accounts.openingBalanceDate,
      })
      .from(accounts)
      .where(eq(accounts.id, accountId));
    if (!account) continue;

    const differenceMinor = link.providerBalanceMinor! - account.currentBalanceMinor;
    if (link.derivedAt) {
      gaps.push({ accountId, gapMinor: differenceMinor });
      continue;
    }

    if (differenceMinor !== 0) {
      const [earliest] = await db
        .select({ date: sql<string | null>`min(${transactions.date})` })
        .from(transactions)
        .where(and(eq(transactions.accountId, accountId), isNull(transactions.deletedAt)));

      await db
        .update(accounts)
        .set({
          openingBalanceMinor: account.openingBalanceMinor + differenceMinor,
          openingBalanceDate:
            account.openingBalanceDate ?? (earliest?.date ? addDaysIso(earliest.date, -1) : null),
        })
        .where(eq(accounts.id, accountId));
      await recomputeAccountBalances([accountId]);
      corrections.push({ accountId, correctionMinor: differenceMinor });
    }
    await db
      .update(openFinanceAccountLinks)
      .set({ openingBalanceDerivedAt: new Date() })
      .where(eq(openFinanceAccountLinks.id, link.linkId));
    gaps.push({ accountId, gapMinor: 0 });
  }

  return { corrections, gaps };
}

/** Legacy row types that can be the same movement as a provider row. */
const LEGACY_DUPLICATE_TYPES = new Set(["income", "expense", "transfer"]);

/** Metadata keys holding what the provider last sent for a renameable column. */
const PROVIDER_DESCRIPTION_KEY = "open_finance.description";
const PROVIDER_MERCHANT_KEY = "open_finance.merchant";

/**
 * Upsert value for a column a person (or a rule) may have renamed.
 *
 * The provider's new value is taken only while the stored one is still what
 * the provider sent last time, which `writeProviderMetadata` records under
 * `key` after every write. A stored value that differs from it was renamed
 * here, and a rename is human work the bank does not get to undo.
 *
 * Rows written before the key existed have no record. For the description the
 * fallback is `raw_description`, which holds the first description the bank
 * sent when it sent no raw text of its own; when it did, the stored value is
 * kept. A missing merchant record reads as NULL, so only an empty merchant
 * takes the provider's. Either way the record is written on this pass, and the
 * next re-read decides on it.
 *
 * The table is referenced by name because `excluded` and a correlated subquery
 * on another table are both in scope here; an unqualified `id` inside the
 * subquery would bind to transaction_metadata.
 */
function keepRenamed(column: "description" | "merchant", key: string): SQL {
  const current = sql.raw(`"transactions"."${column}"`);
  const recorded = sql`(SELECT m.value FROM ${transactionMetadata} m WHERE m.transaction_id = "transactions"."id" AND m.key = ${key})`;
  const previous =
    column === "description"
      ? sql`coalesce(${recorded}, "transactions"."raw_description")`
      : recorded;
  return sql`CASE WHEN ${current} IS NOT DISTINCT FROM ${previous} THEN ${sql.raw(`excluded."${column}"`)} ELSE ${current} END`;
}

/**
 * Take a legacy row out of the ledger because a provider row is the same
 * movement (PRD R10). `rejected` rather than deleted: it stays on record, and
 * `suspected_duplicate_of_id` points at the provider row that replaced it, so
 * the decision can be read and undone (restore) from the transaction itself.
 */
async function retireLegacyDuplicate(
  trx: Trx,
  legacyId: string,
  providerRowId: string,
): Promise<void> {
  await trx
    .update(transactions)
    .set({ status: "rejected", suspectedDuplicateOfId: providerRowId })
    .where(eq(transactions.id, legacyId));
  await trx
    .insert(transactionMetadata)
    .values({ transactionId: legacyId, key: "open_finance.superseded_by", value: providerRowId })
    .onConflictDoUpdate({
      target: [transactionMetadata.transactionId, transactionMetadata.key],
      set: { value: sql`excluded.value` },
    });
}

/**
 * Provider ids on this account that a person or a pairing has already retired.
 *
 * The unique index behind the upsert is partial — `external_id IS NOT NULL AND
 * deleted_at IS NULL` — so a soft-deleted row does not collide and the next run
 * inserts it again. Without this, deleting a provider transaction only makes it
 * disappear until the following sync, and the self-transfer pairing would undo
 * itself every time.
 *
 * Kept apart from `loadExistingWindow` because these rows must not be duplicate
 * detection candidates: a deleted row is not evidence that anything exists.
 */
async function loadSuppressedExternalIds(
  trx: Trx,
  accountId: string,
  rows: readonly NormalizedTransaction[],
): Promise<Set<string>> {
  if (rows.length === 0) return new Set();
  const dates = rows.map((row) => row.date).sort();
  const from = addDaysIso(dates[0]!, -3);
  const to = addDaysIso(dates[dates.length - 1]!, 3);

  const suppressed = await trx
    .select({ externalId: transactions.externalId })
    .from(transactions)
    .where(
      and(
        eq(transactions.accountId, accountId),
        isNotNull(transactions.deletedAt),
        isNotNull(transactions.externalId),
        between(transactions.date, from, to),
      ),
    );
  return new Set(suppressed.map((row) => row.externalId!));
}

/**
 * Existing rows near the incoming dates: the provider ids already stored, and
 * the legacy rows an incoming provider row may duplicate.
 *
 * Bounded to the window the batch actually covers, widened by the tolerance
 * `findDuplicate` uses for a near-date match, so an account with years of
 * history does not get read into memory on every sync.
 */
async function loadExistingWindow(
  trx: Trx,
  accountId: string,
  rows: readonly NormalizedTransaction[],
) {
  if (rows.length === 0) return [];
  const dates = rows.map((row) => row.date).sort();
  const from = addDaysIso(dates[0]!, -3);
  const to = addDaysIso(dates[dates.length - 1]!, 3);

  return trx
    .select({
      id: transactions.id,
      date: transactions.date,
      amountMinor: transactions.amountMinor,
      importHash: transactions.importHash,
      externalId: transactions.externalId,
      status: transactions.status,
      type: transactions.type,
      categoryId: transactions.categoryId,
      transferAccountId: transactions.transferAccountId,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.accountId, accountId),
        isNull(transactions.deletedAt),
        between(transactions.date, from, to),
        notPendingRecurringDraft(),
      ),
    );
}

/**
 * The category the provider suggests, if this user has one by that name.
 *
 * A starting point, not an authority: rules run after the sync and overwrite it.
 * A movement between the user's own accounts gets the transfer label rather than
 * a spending category, and a provider category this installation has no name for
 * is recorded as a gap rather than forced into something approximate.
 *
 * The account kind is part of the question, not context: some of the provider's
 * movement labels cannot mean a movement on a credit card. See
 * `BANK_ONLY_TRANSFER_CATEGORIES`.
 */
function resolveCategoryId(
  row: NormalizedTransaction,
  accountKind: "bank" | "credit",
  categoryIds: ReadonlyMap<string, string>,
  stats: OpenFinanceSyncStats,
): string | null {
  const match = providerCategoryName(row.providerCategory, accountKind);
  if (match.kind === "unmapped") {
    if (row.providerCategory) {
      stats.unmappedCategories = [
        ...new Set([...(stats.unmappedCategories ?? []), row.providerCategory]),
      ];
    }
    return null;
  }
  const id = categoryIds.get(match.name);
  if (!id) {
    stats.missingCategories = [...new Set([...(stats.missingCategories ?? []), match.name])];
    return null;
  }
  return id;
}

/**
 * Provenance and hints, kept beside the transaction rather than inside it.
 *
 * The card-payment tag is the hook for a later phase: the bank-side debit of a
 * card bill is booked as an ordinary expense today, which PRD R4 says it should
 * not be, and tagging it now means that pair can be turned into a transfer
 * without re-fetching anything from the provider.
 */
async function writeProviderMetadata(
  trx: Trx,
  transactionId: string,
  row: NormalizedTransaction,
): Promise<void> {
  const entries: { key: string; value: string }[] = [
    { key: "open_finance.provider", value: "pluggy" },
    // What the provider sent this time, so the next re-read can tell a rename
    // from a stale value. See `keepRenamed`.
    { key: PROVIDER_DESCRIPTION_KEY, value: row.description },
  ];
  if (row.merchant) {
    entries.push({ key: PROVIDER_MERCHANT_KEY, value: row.merchant });
  } else {
    await trx
      .delete(transactionMetadata)
      .where(
        and(
          eq(transactionMetadata.transactionId, transactionId),
          eq(transactionMetadata.key, PROVIDER_MERCHANT_KEY),
        ),
      );
  }
  if (row.providerCategory) {
    entries.push({ key: "open_finance.category", value: row.providerCategory });
  }
  if (row.billExternalId) {
    entries.push({ key: "open_finance.bill_id", value: row.billExternalId });
  }
  if (row.billForecastMonth) {
    entries.push({ key: "open_finance.bill_month", value: row.billForecastMonth });
  }
  if (row.installment) {
    entries.push({
      key: "open_finance.installment",
      value: `${row.installment.number}/${row.installment.total}`,
    });
    if (row.installment.purchaseDate) {
      entries.push({ key: "open_finance.purchase_date", value: row.installment.purchaseDate });
    }
  }
  if (row.cardPaymentCandidate) {
    entries.push({ key: "open_finance.card_payment_candidate", value: "true" });
  }

  await trx
    .insert(transactionMetadata)
    .values(entries.map((entry) => ({ transactionId, ...entry })))
    .onConflictDoUpdate({
      target: [transactionMetadata.transactionId, transactionMetadata.key],
      set: { value: sql`excluded.value` },
    });
}

/** Every active connection of one user. Used by the manual "sync all" path. */
export async function syncAllConnectionsForUser(
  userId: string,
  options: SyncOptions,
): Promise<SyncRunSummary[]> {
  const connections = await db.query.openFinanceConnections.findMany({
    where: and(
      eq(openFinanceConnections.userId, userId),
      eq(openFinanceConnections.isActive, true),
    ),
  });
  const summaries: SyncRunSummary[] = [];
  for (const connection of connections) {
    summaries.push(await syncConnection(userId, connection.id, options));
  }
  return summaries;
}

/**
 * Every active connection of every user — the scheduled job's entry point.
 *
 * Jobs in this app carry no payload and no user, so the fan-out happens here.
 * One user's broken connection must not stop the next user's sync, so each
 * connection is isolated.
 */
export async function syncAllConnections(
  options: SyncOptions,
): Promise<{ connections: number; ok: number; failed: number }> {
  const connections = await db
    .select({ id: openFinanceConnections.id, userId: openFinanceConnections.userId })
    .from(openFinanceConnections)
    .where(eq(openFinanceConnections.isActive, true));

  let ok = 0;
  let failed = 0;
  for (const connection of connections) {
    try {
      const summary = await syncConnection(connection.userId, connection.id, options);
      if (summary.status === "ok" || summary.status === "skipped") ok += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { connections: connections.length, ok, failed };
}

/**
 * Turn bank outflows that settled a card bill into transfers.
 *
 * Only the bank side is ever stored. `deriveLedgerCycles` already reads card
 * payments that way — "a transfer is one row on the source account, its
 * destination leg is derived, never stored" — so this points the existing row at
 * the card rather than inventing a second one. `recomputeAccountBalances` then
 * credits the card automatically, which is what stops a card fed only with
 * purchases from drifting further into debt every month.
 *
 * Idempotent: a leg that has already been matched is not offered again, and a
 * row that is already a transfer is not a candidate.
 */
export async function pairCardPayments(
  userId: string,
): Promise<{ matched: number; ambiguous: number; touchedAccountIds: string[] }> {
  const legs = await db
    .select({
      cardAccountId: openFinanceCardPayments.accountId,
      date: openFinanceCardPayments.paidAt,
      amountMinor: openFinanceCardPayments.amountMinor,
      id: openFinanceCardPayments.id,
      bookedTransactionId: openFinanceCardPayments.bookedTransactionId,
    })
    .from(openFinanceCardPayments)
    .where(
      and(
        eq(openFinanceCardPayments.userId, userId),
        isNull(openFinanceCardPayments.matchedTransactionId),
        isNotNull(openFinanceCardPayments.accountId),
      ),
    );
  if (legs.length === 0) return { matched: 0, ambiguous: 0, touchedAccountIds: [] };

  // Candidates are rows that are still ordinary expenses and that something says
  // are a bill payment: the tag this sync writes, or — for rows already stored
  // before the tag learned to read it — the provider's own category.
  //
  // `exists` rather than a join, because two matching metadata rows on one
  // transaction would otherwise offer it twice and let one payment consume two
  // legs.
  const candidates = await db
    .select({
      transactionId: transactions.id,
      date: transactions.date,
      amountMinor: transactions.amountMinor,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, "expense"),
        isNull(transactions.deletedAt),
        exists(
          db
            .select({ one: sql`1` })
            .from(transactionMetadata)
            .where(
              and(
                eq(transactionMetadata.transactionId, transactions.id),
                or(
                  eq(transactionMetadata.key, "open_finance.card_payment_candidate"),
                  and(
                    eq(transactionMetadata.key, "open_finance.category"),
                    eq(transactionMetadata.value, CARD_PAYMENT_PROVIDER_CATEGORY),
                  ),
                ),
              ),
            ),
        ),
      ),
    );
  if (candidates.length === 0) return { matched: 0, ambiguous: 0, touchedAccountIds: [] };

  const decisions = matchCardPayments(
    candidates,
    legs.map((leg) => ({
      id: leg.id,
      cardAccountId: leg.cardAccountId!,
      date: leg.date,
      amountMinor: leg.amountMinor,
    })) satisfies CardPaymentLeg[],
  );

  const [transferCategory] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.userId, userId), eq(categories.name, TRANSFER_CATEGORY_NAME)));
  const transferCategoryId = transferCategory?.id ?? null;

  let matched = 0;
  let ambiguous = 0;
  const touchedAccountIds = new Set<string>();
  for (const decision of decisions) {
    if (decision.kind === "ambiguous") {
      ambiguous += 1;
      continue;
    }
    if (decision.kind !== "matched") continue;

    await db.transaction(async (trx) => {
      await trx
        .update(transactions)
        .set({
          type: "transfer",
          transferAccountId: decision.cardAccountId,
          // Labelled as a movement rather than left blank: whatever spending
          // category a rule guessed is wrong by definition (R5), but blank told
          // the reader nothing about what the row is.
          categoryId: transferCategoryId,
        })
        .where(eq(transactions.id, decision.transactionId));

      // The exact leg the matcher consumed. It used to be looked up again by
      // card, date and amount, which cannot work: the window exists so the two
      // legs may fall on different days, and when the key missed, the fallback
      // marked every open leg on that card as settled by this one payment.
      await trx
        .update(openFinanceCardPayments)
        .set({ matchedTransactionId: decision.transactionId, matchedAt: new Date(), bookedTransactionId: null })
        .where(eq(openFinanceCardPayments.id, decision.legId));

      // The credit was booked on the card while its outflow was missing; the
      // transfer now credits the card, so the stand-in goes.
      const booked = legs.find((leg) => leg.id === decision.legId)?.bookedTransactionId;
      if (booked) await trx.delete(transactions).where(eq(transactions.id, booked));

      await trx
        .insert(transactionMetadata)
        .values({
          transactionId: decision.transactionId,
          key: "open_finance.card_payment_matched",
          value: decision.cardAccountId,
        })
        .onConflictDoNothing();
    });
    matched += 1;
    touchedAccountIds.add(decision.cardAccountId);
  }

  return { matched, ambiguous, touchedAccountIds: [...touchedAccountIds] };
}

/**
 * Turn two provider rows that are one movement between own accounts into a transfer.
 *
 * When both accounts are connected, the same money is stored twice: a credit on
 * the destination that reads as income, a debit on the source that reads as
 * spending. PRD R5 says that nets to zero, so the outflow becomes the transfer
 * and points at the destination, and the inflow is soft-deleted — the ledger
 * derives the destination leg from the surviving row (`recomputeAccountBalances`
 * adds `-amount` wherever `transfer_account_id` names the account), so keeping
 * both would credit the destination twice.
 *
 * Balances are therefore unchanged by pairing, which is the point: the money was
 * always right, only its shape was wrong. What changes is that the amount stops
 * being counted as income and as an expense.
 *
 * Only provider rows are candidates. A row someone typed by hand is theirs, and
 * a sync has no business retiring it.
 *
 * Idempotent, and unbounded in time for the same reason `pairCardPayments` is.
 * The two legs routinely arrive from different connections on different days,
 * and a newly connected account backfills a year at once, so a window would
 * decide by age what is really a question of what has arrived. The candidate set
 * shrinks as it works — a paired outflow is a `transfer` and no longer a
 * candidate, the retired inflow is soft-deleted and not offered again, nor
 * re-created, which is what `loadSuppressedExternalIds` exists for.
 */
export async function pairSelfTransfers(
  userId: string,
): Promise<{ matched: number; ambiguous: number; touchedAccountIds: string[] }> {
  const rows = await db
    .select({
      transactionId: transactions.id,
      accountId: transactions.accountId,
      date: transactions.date,
      amountMinor: transactions.amountMinor,
      providerCategory: transactionMetadata.value,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(
      transactionMetadata,
      and(
        eq(transactionMetadata.transactionId, transactions.id),
        eq(transactionMetadata.key, "open_finance.category"),
      ),
    )
    .where(
      and(
        eq(transactions.userId, userId),
        inArray(transactions.type, ["income", "expense"]),
        // A movement out of a card is a refund or a bill settlement, and the
        // card path owns both.
        eq(accounts.type, "asset"),
        isNotNull(transactions.externalId),
        isNull(transactions.deletedAt),
        inArray(transactions.status, ["imported", "reviewed", "posted"]),
      ),
    );
  if (rows.length === 0) return { matched: 0, ambiguous: 0, touchedAccountIds: [] };

  const decisions = matchSelfTransfers(
    rows.map((row) => ({
      transactionId: row.transactionId,
      accountId: row.accountId,
      date: row.date,
      amountMinor: row.amountMinor,
      sameOwnerHint: isSameOwnerCategory(row.providerCategory),
    })) satisfies SelfTransferLeg[],
  );

  const [transferCategory] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.userId, userId), eq(categories.name, TRANSFER_CATEGORY_NAME)));
  const transferCategoryId = transferCategory?.id ?? null;

  const accountOf = new Map(rows.map((row) => [row.transactionId, row.accountId]));

  let matched = 0;
  let ambiguous = 0;
  const touchedAccountIds = new Set<string>();
  for (const decision of decisions) {
    if (decision.kind === "ambiguous") {
      ambiguous += 1;
      continue;
    }
    if (decision.kind !== "matched") continue;

    await db.transaction(async (trx) => {
      await trx
        .update(transactions)
        .set({
          type: "transfer",
          transferAccountId: decision.inflowAccountId,
          // Whatever spending category a rule guessed is wrong by definition
          // (R5), but blank would tell the reader nothing about what the row is.
          categoryId: transferCategoryId,
        })
        .where(eq(transactions.id, decision.outflowTransactionId));

      // Soft-deleted rather than rewritten: the surviving transfer carries the
      // money, and `deleted_at` is what keeps this reversible and auditable.
      await trx
        .update(transactions)
        .set({ deletedAt: new Date(), categoryId: transferCategoryId })
        .where(eq(transactions.id, decision.inflowTransactionId));

      await trx
        .insert(transactionMetadata)
        .values([
          {
            transactionId: decision.outflowTransactionId,
            key: "open_finance.self_transfer_matched",
            value: decision.inflowTransactionId,
          },
          {
            transactionId: decision.inflowTransactionId,
            key: "open_finance.self_transfer_suppressed",
            value: decision.outflowTransactionId,
          },
        ])
        .onConflictDoNothing();
    });

    matched += 1;
    touchedAccountIds.add(decision.inflowAccountId);
    const source = accountOf.get(decision.outflowTransactionId);
    if (source) touchedAccountIds.add(source);
  }

  return { matched, ambiguous, touchedAccountIds: [...touchedAccountIds] };
}

/** How long a card credit waits for the paying outflow before it is booked on its own. */
const CARD_CREDIT_GRACE_DAYS = 5;

/**
 * Remove the provider rows of one account that the bank stopped returning.
 *
 * The sync reads the account's whole window on every run, so a row stored
 * earlier and absent now was withdrawn at the source: an authorization that
 * never settled, a card parcel Pluggy re-issued under a new id (the new one is
 * inserted by the same run), a charge reversed before it posted. Keeping it
 * counted money the bank no longer shows — the drift the opening balance used
 * to absorb.
 *
 * Deleted outright rather than soft-deleted: a soft-deleted provider id is
 * suppressed forever (`loadSuppressedExternalIds`), and this one should come
 * back if the bank ever sends it again. A card purchase it owned goes with it
 * (cascade), and the re-issued row registers its own.
 *
 * Held instead of removed, for a person to look at: a row that paid a bill or
 * is one leg of a transfer — both carry decisions beyond the bank's row — and
 * everything, when more than a quarter of the window vanished at once, which
 * is what a provider outage that returns a partial list looks like. The three
 * days at the window's edge are left alone because the boundary can fall
 * either side of a time zone.
 */
export async function removeVanishedRows(
  trx: Trx,
  args: { accountId: string; fetchedIds: Set<string>; from: string; today: string },
): Promise<{ removed: number; held: number; touchedAccountIds: string[] }> {
  const none = { removed: 0, held: 0, touchedAccountIds: [] as string[] };
  if (args.fetchedIds.size === 0) return none;

  const stored = await trx
    .select({
      id: transactions.id,
      externalId: transactions.externalId,
      type: transactions.type,
      billId: transactions.billId,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.accountId, args.accountId),
        isNotNull(transactions.externalId),
        isNull(transactions.deletedAt),
        between(transactions.date, addDaysIso(args.from, 3), args.today),
      ),
    );
  const vanished = stored.filter((row) => !args.fetchedIds.has(row.externalId!));
  if (vanished.length === 0) return none;

  if (vanished.length > Math.max(20, Math.ceil(args.fetchedIds.size * 0.25))) {
    return { removed: 0, held: vanished.length, touchedAccountIds: [] };
  }

  const removable = vanished.filter((row) => row.type !== "transfer" && row.billId === null);
  if (removable.length > 0) {
    // A parcel that row had billed is owed again until its real row arrives
    // (the re-issued one, usually in this same run). Left `billed` with no
    // charge, it dropped out of both the ledger and the forecast.
    await trx
      .update(installments)
      .set({ status: "projected", transactionId: null })
      .where(
        inArray(
          installments.transactionId,
          removable.map((row) => row.id),
        ),
      );
    await trx.delete(transactions).where(
      inArray(
        transactions.id,
        removable.map((row) => row.id),
      ),
    );
  }
  return {
    removed: removable.length,
    held: vanished.length - removable.length,
    touchedAccountIds: [args.accountId],
  };
}

/**
 * Forget the card credits of one account the bank stopped returning, so a
 * credit Pluggy re-issued under a new id is not booked twice. A matched one
 * stays: it is the evidence behind a transfer.
 */
export async function removeVanishedCardCredits(
  trx: Trx,
  args: { linkId: string; fetchedIds: Set<string>; from: string; today: string },
): Promise<string[]> {
  if (args.fetchedIds.size === 0) return [];
  const stored = await trx
    .select({
      id: openFinanceCardPayments.id,
      providerTransactionId: openFinanceCardPayments.providerTransactionId,
      bookedTransactionId: openFinanceCardPayments.bookedTransactionId,
    })
    .from(openFinanceCardPayments)
    .where(
      and(
        eq(openFinanceCardPayments.accountLinkId, args.linkId),
        isNull(openFinanceCardPayments.matchedTransactionId),
        between(openFinanceCardPayments.paidAt, addDaysIso(args.from, 3), args.today),
      ),
    );
  const gone = stored.filter((leg) => !args.fetchedIds.has(leg.providerTransactionId));
  if (gone.length === 0) return [];
  const booked = gone.map((leg) => leg.bookedTransactionId).filter((id): id is string => id !== null);
  if (booked.length > 0) await trx.delete(transactions).where(inArray(transactions.id, booked));
  await trx.delete(openFinanceCardPayments).where(
    inArray(
      openFinanceCardPayments.id,
      gone.map((leg) => leg.id),
    ),
  );
  return gone.map((leg) => leg.providerTransactionId);
}

/**
 * Book on the card the credits no paying account explains.
 *
 * A credit on a card is first held back as the card side of a bill payment
 * (PRD R4): the bank's outflow is what gets booked, as a transfer to the card.
 * But not every credit has that outflow in a connected account — a refund, a
 * cashback, an IOF reversal, a bill paid from an account Horizon does not see.
 * Dropping those left the card owing money it had been credited, and the
 * opening balance silently made up the difference. After a grace period for
 * the paying side to arrive, such a credit is booked on the card as income,
 * under its own provider id; if the outflow turns up later after all,
 * `pairCardPayments` replaces the booked row with the transfer.
 */
export async function bookUnmatchedCardCredits(
  userId: string,
  today: string,
): Promise<{ booked: number; touchedAccountIds: string[] }> {
  const cutoff = addDaysIso(today, -CARD_CREDIT_GRACE_DAYS);
  const legs = await db
    .select({
      id: openFinanceCardPayments.id,
      accountId: openFinanceCardPayments.accountId,
      providerTransactionId: openFinanceCardPayments.providerTransactionId,
      paidAt: openFinanceCardPayments.paidAt,
      amountMinor: openFinanceCardPayments.amountMinor,
      description: openFinanceCardPayments.description,
      currencyCode: accounts.currencyCode,
    })
    .from(openFinanceCardPayments)
    .innerJoin(accounts, eq(accounts.id, openFinanceCardPayments.accountId))
    .where(
      and(
        eq(openFinanceCardPayments.userId, userId),
        isNull(openFinanceCardPayments.matchedTransactionId),
        isNull(openFinanceCardPayments.bookedTransactionId),
        lte(openFinanceCardPayments.paidAt, cutoff),
      ),
    );

  const touched = new Set<string>();
  for (const leg of legs) {
    const description = leg.description?.trim() || "Card credit";
    // A bill paid from an account Horizon does not see is money moving between
    // the user's own pockets, not income: booked as an adjustment it moves the
    // card's balance and no report. A refund or a cashback is money coming in.
    const type = looksLikeCardCreditPayment(description) ? "adjustment" : "income";
    await db.transaction(async (trx) => {
      const [written] = await trx
        .insert(transactions)
        .values({
          userId,
          accountId: leg.accountId!,
          type,
          status: "posted",
          date: leg.paidAt,
          amountMinor: leg.amountMinor,
          currencyCode: leg.currencyCode,
          description,
          rawDescription: description,
          externalId: leg.providerTransactionId,
          importHash: computeImportHash({
            accountId: leg.accountId!,
            date: leg.paidAt,
            amountMinor: leg.amountMinor,
            description,
          }),
        })
        .onConflictDoUpdate({
          target: [transactions.accountId, transactions.externalId],
          targetWhere: sql`external_id IS NOT NULL AND deleted_at IS NULL`,
          set: { amountMinor: leg.amountMinor, date: leg.paidAt, updatedAt: new Date() },
        })
        .returning({ id: transactions.id });
      if (!written) return;
      await trx
        .insert(transactionSplits)
        .values({ transactionId: written.id, amountMinor: leg.amountMinor, sortOrder: 0 })
        .onConflictDoNothing();
      await trx
        .insert(transactionMetadata)
        .values({ transactionId: written.id, key: "open_finance.card_credit", value: leg.id })
        .onConflictDoNothing();
      await trx
        .update(openFinanceCardPayments)
        .set({ bookedTransactionId: written.id })
        .where(eq(openFinanceCardPayments.id, leg.id));
    });
    touched.add(leg.accountId!);
  }
  return { booked: legs.length, touchedAccountIds: [...touched] };
}
