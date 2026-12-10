import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { accountBalances, accounts, db, transactionMetadata, transactions } from "@horizon/db";
import { addMonthsClamped, todayIso } from "@horizon/domain";
import { getUserSettings } from "@/modules/settings/queries";

export type AccountRow = typeof accounts.$inferSelect;

export async function listAccounts(userId: string): Promise<AccountRow[]> {
  return db.query.accounts.findMany({
    where: and(eq(accounts.userId, userId)),
    orderBy: [asc(accounts.isArchived), asc(accounts.type), asc(accounts.name)],
  });
}

/**
 * The accounts the screens show and offer in pickers. Archived accounts are
 * kept for history (and the MCP tools still find them by name), but no screen
 * lists them.
 */
export async function listActiveAccounts(userId: string): Promise<AccountRow[]> {
  return db.query.accounts.findMany({
    where: and(eq(accounts.userId, userId), eq(accounts.isArchived, false)),
    orderBy: [asc(accounts.type), asc(accounts.name)],
  });
}

export async function getAccount(
  userId: string,
  accountId: string,
): Promise<AccountRow | undefined> {
  return db.query.accounts.findFirst({
    where: and(eq(accounts.id, accountId), eq(accounts.userId, userId)),
  });
}

/** Balance snapshots for the trend chart (last `months` months). */
export async function getAccountBalanceHistory(
  userId: string,
  accountId: string,
  months = 4,
) {
  const account = await getAccount(userId, accountId);
  if (!account) return [];
  const since = addMonthsClamped(todayIso(), -months);
  return db.query.accountBalances.findMany({
    where: and(
      eq(accountBalances.accountId, accountId),
      gte(accountBalances.date, since),
    ),
    orderBy: [asc(accountBalances.date)],
  });
}

/** All users' snapshots since a date — powers net worth charts. */
export async function getBalanceSnapshots(userId: string, sinceIso: string) {
  const { currencyCode } = await getUserSettings(userId);
  const rows = await db
    .select({
      accountId: accountBalances.accountId,
      date: accountBalances.date,
      balanceMinor: accountBalances.balanceMinor,
    })
    .from(accountBalances)
    .innerJoin(accounts, eq(accountBalances.accountId, accounts.id))
    .where(
      and(
        eq(accounts.userId, userId),
        eq(accounts.currencyCode, currencyCode),
        eq(accounts.includeInNetWorth, true),
        gte(accountBalances.date, sinceIso),
      ),
    )
    .orderBy(asc(accountBalances.date));
  return rows;
}

export interface NetWorthSummary {
  netWorthMinor: number;
  assetsMinor: number;
  liabilitiesMinor: number;
  currencyCode: string;
}

type BalanceDatabase = Pick<typeof db, "execute" | "insert"> & {
  query: { accounts: Pick<typeof db.query.accounts, "findMany"> };
};

export async function getNetWorthSummary(
  userId: string,
): Promise<NetWorthSummary> {
  const { currencyCode } = await getUserSettings(userId);
  const rows = await db.query.accounts.findMany({
    where: and(
      eq(accounts.userId, userId),
      eq(accounts.currencyCode, currencyCode),
      eq(accounts.includeInNetWorth, true),
      eq(accounts.isArchived, false),
    ),
  });
  let assets = 0;
  let liabilities = 0;
  for (const account of rows) {
    if (account.currentBalanceMinor >= 0) assets += account.currentBalanceMinor;
    else liabilities += -account.currentBalanceMinor;
  }
  return {
    netWorthMinor: assets - liabilities,
    assetsMinor: assets,
    liabilitiesMinor: liabilities,
    currencyCode,
  };
}

/**
 * Recompute and cache the live balance for the given accounts from the
 * ledger (opening balance + signed amounts + incoming transfers).
 */
export async function recomputeAccountBalances(
  accountIds: string[],
  database: BalanceDatabase = db,
): Promise<void> {
  if (accountIds.length === 0) return;
  const ledger = sql`'imported','reviewed','posted'`;
  await database.execute(sql`
    UPDATE ${accounts} a
    SET current_balance_minor = a.opening_balance_minor
      + COALESCE((
          SELECT SUM(t.amount_minor) FROM ${transactions} t
          WHERE t.account_id = a.id
            AND t.status::text IN (${ledger})
            AND t.deleted_at IS NULL
        ), 0)
      + COALESCE((
          SELECT SUM(-t.amount_minor) FROM ${transactions} t
          WHERE t.transfer_account_id = a.id
            AND t.user_id = a.user_id
            AND t.type = 'transfer'
            AND t.status::text IN (${ledger})
            AND t.deleted_at IS NULL
        ), 0)
      -- A card owes the parcels still to come too, and the bank counts them in
      -- its balance ("limite usado"): a purchase in 21x adds all 21 the day it
      -- is made. Some issuers list every parcel at once (Inter), others one per
      -- statement (Santander), so what is still missing is read from the rows
      -- themselves: per purchase — the bank's description, its parcel count and
      -- the issuer's purchase date — the parcels after the highest one listed,
      -- at that parcel's amount.
      -- Installment plans are not used: they are a forecast model, and a plan
      -- split or duplicated by an older sync would count parcels twice.
      - CASE WHEN a.type = 'credit_card' THEN COALESCE((
          SELECT SUM((g.total - g.listed) * g.parcel)
          FROM (
            SELECT
              split_part(inst.value, '/', 2)::int AS total,
              max(split_part(inst.value, '/', 1)::int) AS listed,
              (array_agg(-t.amount_minor ORDER BY split_part(inst.value, '/', 1)::int DESC, t.amount_minor, t.id))[1] AS parcel
            FROM ${transactions} t
            JOIN ${transactionMetadata} inst
              ON inst.transaction_id = t.id AND inst.key = 'open_finance.installment'
            LEFT JOIN ${transactionMetadata} name
              ON name.transaction_id = t.id AND name.key = 'open_finance.description'
            LEFT JOIN ${transactionMetadata} bought
              ON bought.transaction_id = t.id AND bought.key = 'open_finance.purchase_date'
            WHERE t.account_id = a.id
              AND t.status::text IN (${ledger})
              AND t.deleted_at IS NULL
            -- Two purchases at one shop on the same terms are told apart by
            -- the day they were made, which the issuer puts on every parcel.
            -- Some issuers write the parcel into the description ("LOJA 2/6");
            -- without it every parcel would read as a purchase of its own.
            GROUP BY regexp_replace(lower(trim(coalesce(name.value, t.raw_description, t.description))), '\\s*(parc(ela)?\\s*)?\\d{1,2}\\s*/\\s*\\d{1,2}$', ''),
              split_part(inst.value, '/', 2), coalesce(bought.value, '')
          ) g
          WHERE g.total > g.listed
        ), 0) ELSE 0 END
    WHERE a.id = ANY(${sql.param(accountIds)}::uuid[])
  `);

  // Refresh today's snapshot so charts stay truthful.
  const today = todayIso();
  const fresh = await database.query.accounts.findMany({
    where: inArray(accounts.id, accountIds),
  });
  for (const account of fresh) {
    await database
      .insert(accountBalances)
      .values({
        accountId: account.id,
        date: today,
        balanceMinor: account.currentBalanceMinor,
        currencyCode: account.currencyCode,
      })
      .onConflictDoUpdate({
        target: [accountBalances.accountId, accountBalances.date],
        set: { balanceMinor: account.currentBalanceMinor },
      });
  }
}

/** Recent transactions touching one account (including incoming transfers). */
export async function getAccountTransactions(
  userId: string,
  accountId: string,
  limit = 30,
) {
  return db.query.transactions.findMany({
    where: and(
      eq(transactions.userId, userId),
      isNull(transactions.deletedAt),
      sql`(${transactions.accountId} = ${accountId} OR ${transactions.transferAccountId} = ${accountId})`,
    ),
    with: { category: true, account: true, transferAccount: true },
    orderBy: [desc(transactions.date), desc(transactions.createdAt)],
    limit,
  });
}
