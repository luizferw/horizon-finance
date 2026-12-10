import "server-only";
import { and, desc, eq } from "drizzle-orm";
import {
  accounts,
  db,
  openFinanceAccountLinks,
  openFinanceConnections,
  openFinanceSyncRuns,
} from "@horizon/db";
import { env } from "@/lib/env";

export type ConnectionRow = typeof openFinanceConnections.$inferSelect;
export type AccountLinkRow = typeof openFinanceAccountLinks.$inferSelect;
export type SyncRunRow = typeof openFinanceSyncRuns.$inferSelect;

export interface ConnectionView extends ConnectionRow {
  links: (AccountLinkRow & { accountName: string | null })[];
  lastRun: SyncRunRow | null;
  /** Whole days since the provider last reached the institution, or null. */
  dataAgeDays: number | null;
  consentExpired: boolean;
}

export function isOpenFinanceEnabled(): boolean {
  const config = env();
  return config.PLUGGY_ENABLED && Boolean(config.PLUGGY_CLIENT_ID && config.PLUGGY_CLIENT_SECRET);
}

/**
 * Every connection of one user with enough context to render the settings page.
 *
 * The account name is joined in because a link is meaningless to a person
 * without it: "vinculado a «Nubank Conta»" is a decision they can check, a uuid
 * is not.
 */
export async function listConnections(userId: string): Promise<ConnectionView[]> {
  const connections = await db.query.openFinanceConnections.findMany({
    where: eq(openFinanceConnections.userId, userId),
    orderBy: [desc(openFinanceConnections.createdAt)],
  });
  if (connections.length === 0) return [];

  const links = await db
    .select({
      link: openFinanceAccountLinks,
      accountName: accounts.name,
    })
    .from(openFinanceAccountLinks)
    .leftJoin(accounts, eq(accounts.id, openFinanceAccountLinks.accountId))
    .where(eq(openFinanceAccountLinks.userId, userId));

  const runs = await db.query.openFinanceSyncRuns.findMany({
    where: eq(openFinanceSyncRuns.userId, userId),
    orderBy: [desc(openFinanceSyncRuns.startedAt)],
    limit: 200,
  });

  const now = Date.now();
  return connections.map((connection) => ({
    ...connection,
    links: links
      .filter((row) => row.link.connectionId === connection.id)
      .map((row) => ({ ...row.link, accountName: row.accountName }))
      .sort((left, right) => (left.providerName ?? "").localeCompare(right.providerName ?? "")),
    lastRun: runs.find((run) => run.connectionId === connection.id) ?? null,
    dataAgeDays: connection.providerLastUpdatedAt
      ? Math.floor((now - connection.providerLastUpdatedAt.getTime()) / 86_400_000)
      : null,
    consentExpired: connection.consentExpiresAt
      ? connection.consentExpiresAt.getTime() <= now
      : false,
  }));
}

export async function getConnection(
  userId: string,
  connectionId: string,
): Promise<ConnectionRow | undefined> {
  return db.query.openFinanceConnections.findFirst({
    where: and(
      eq(openFinanceConnections.id, connectionId),
      eq(openFinanceConnections.userId, userId),
    ),
  });
}

export async function listSyncRuns(userId: string, limit = 20): Promise<SyncRunRow[]> {
  return db.query.openFinanceSyncRuns.findMany({
    where: eq(openFinanceSyncRuns.userId, userId),
    orderBy: [desc(openFinanceSyncRuns.startedAt)],
    limit,
  });
}

/** The user's accounts, for the override control on a link decision. */
export async function listLinkTargets(userId: string) {
  return db
    .select({
      id: accounts.id,
      name: accounts.name,
      type: accounts.type,
      currencyCode: accounts.currencyCode,
    })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.isArchived, false)))
    .orderBy(accounts.name);
}

/** How long a gap may last before it is more than Pluggy's own update lag. */
const GAP_GRACE_HOURS = 48;

export interface BalanceGap {
  accountId: string;
  name: string;
  currencyCode: string;
  /** Bank balance minus the ledger after the latest sync; positive: the bank shows more. */
  gapMinor: number;
  /** When the current run of non-zero gaps began. */
  since: string;
  /** Lasted past the grace: a missing, extra or changed transaction, not lag. */
  persistent: boolean;
}

/**
 * What the ledger does not explain, per Open Finance account.
 *
 * Every sync records, for the accounts it read, the bank's balance minus the
 * ledger (`stats.balanceGaps`). The opening balance is anchored once, so that
 * figure is zero whenever every movement is accounted for. A gap right after a
 * sync is usually Pluggy publishing the balance and the transactions at
 * different moments, and it closes on the next run; one that outlives
 * `GAP_GRACE_HOURS` is reported as persistent.
 */
export async function getBalanceGaps(userId: string, now: Date = new Date()): Promise<BalanceGap[]> {
  const runs = await db
    .select({ startedAt: openFinanceSyncRuns.startedAt, stats: openFinanceSyncRuns.stats })
    .from(openFinanceSyncRuns)
    .where(eq(openFinanceSyncRuns.userId, userId))
    .orderBy(desc(openFinanceSyncRuns.startedAt))
    .limit(300);

  // Newest first: the first figure seen per account is the current one, and
  // the run of non-zero gaps continues back until a zero (or the account's
  // first anchored run) breaks it.
  const state = new Map<string, { gapMinor: number; since: Date; open: boolean }>();
  for (const run of runs) {
    for (const entry of run.stats.balanceGaps ?? []) {
      const current = state.get(entry.accountId);
      if (!current) {
        state.set(entry.accountId, { gapMinor: entry.gapMinor, since: run.startedAt, open: entry.gapMinor !== 0 });
      } else if (current.open) {
        if (entry.gapMinor === 0) current.open = false;
        else current.since = run.startedAt;
      }
    }
  }

  const open = [...state].filter(([, value]) => value.gapMinor !== 0);
  if (open.length === 0) return [];
  const rows = await db
    .select({ id: accounts.id, name: accounts.name, currencyCode: accounts.currencyCode })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.isArchived, false)));
  const byId = new Map(rows.map((row) => [row.id, row]));

  return open
    .filter(([accountId]) => byId.has(accountId))
    .map(([accountId, value]) => ({
      accountId,
      name: byId.get(accountId)!.name,
      currencyCode: byId.get(accountId)!.currencyCode,
      gapMinor: value.gapMinor,
      since: value.since.toISOString(),
      persistent: now.getTime() - value.since.getTime() >= GAP_GRACE_HOURS * 3_600_000,
    }));
}
