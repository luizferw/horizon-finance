import "server-only";
import { z } from "zod";
import { addDays, formatMoney, todayIso } from "@horizon/domain";
import {
  getAccount,
  getAccountBalanceHistory,
  getAccountTransactions,
  getNetWorthSummary,
  listAccounts,
} from "@/modules/accounts/queries";
import {
  getYearSummary,
  getMonthlyFlows,
  getNetWorthSeries,
  getRecentCashflow,
} from "@/modules/reports/queries";
import {
  getTransaction,
  listTransactions,
  sumTransactions,
} from "@/modules/transactions/queries";
import { transactionSource } from "@/modules/transactions/source";
import {
  transactionStatusSchema,
  transactionTypeSchema,
} from "@/modules/transactions/validators";
import { getRuleSuggestions, listRuleRuns, listRules } from "@/modules/rules/queries";
import { getPatternsView } from "@/modules/patterns/queries";
import { listBillAutoPayTexts, listBills } from "@/modules/bills/queries";
import { listRecurring } from "@/modules/recurring/queries";
import { loadRecurringReconciliation } from "@/modules/recurring/reconcile";
import { listGoals } from "@/modules/goals/queries";
import { loadSavingsPlans } from "@/modules/goals/savings";
import { listArchivedBudgets, listBudgetsWithProgress } from "@/modules/budgets/queries";
import { getUserSettings, hasSavedSettings } from "@/modules/settings/queries";
import { getSystemHealth } from "@/modules/system/queries";
import { isJobStale } from "@/modules/system/schedule";
import {
  isOpenFinanceEnabled,
  listConnections,
  listLinkTargets,
  listSyncRuns,
} from "@/modules/open-finance/queries";
import { listCategories } from "@/modules/taxonomy/queries";
import { listTags } from "@/modules/tags/queries";
import { isoDateSchema, monthLabel, read, resolveNamedTag } from "./shared";
import type { ReadTool } from "../types";
import { BRAND_SHORT } from "@/lib/brand";

/* ── helpers ────────────────────────────────────────────────────────────── */

const uuid = z.string().uuid();

/** Any account the user owns, archived included, by exact then partial name. */
async function findAccountByName(userId: string, name: string) {
  const accounts = await listAccounts(userId);
  const h = name.toLowerCase();
  const account =
    accounts.find((a) => a.name.toLowerCase() === h) ??
    accounts.find((a) => a.name.toLowerCase().includes(h));
  if (!account) throw new Error(`No account matching "${name}".`);
  return account;
}

async function findCategoryByName(userId: string, name: string) {
  const categories = await listCategories(userId);
  const h = name.toLowerCase();
  const category =
    categories.find((c) => c.name.toLowerCase() === h) ??
    categories.find((c) => c.name.toLowerCase().includes(h));
  if (!category) throw new Error(`No category matching "${name}".`);
  return category;
}

function iso(value: Date | null | undefined) {
  return value ? value.toISOString() : null;
}

/** Infinity (spending against a zero plan) does not survive JSON. */
function finiteOrNull(n: number) {
  return Number.isFinite(n) ? n : null;
}

function daysBetweenIso(fromIso: string, toIso: string) {
  return Math.round(
    (Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000,
  );
}

const LEDGER_STATUSES_NOTE =
  "Only transactions in a ledger status (imported, reviewed, posted) count; pending and rejected ones and soft-deleted rows are excluded.";

const CONDITION_LABEL: Record<string, string> = {
  description_contains: "description contains",
  raw_text_contains: "raw text contains",
  amount_greater_than: "amount greater than",
  amount_less_than: "amount less than",
  amount_equals: "amount equals",
  account_is: "account is",
  transaction_type_is: "type is",
};

/* ── tools ──────────────────────────────────────────────────────────────── */

export const ledgerReadsTools: ReadTool[] = [
  /* ── transactions ──────────────────────────────────────────────────────── */

  read({
    name: "search_transactions",
    title: "Search transactions",
    description:
      "The Transactions page: the full ledger, newest first (by date, then creation time), with the same filters and pagination as the screen. Filters: q (case-insensitive substring of description, merchant or raw bank description — notes and narration are encrypted and cannot be searched), account (by accountId or account name, exact else partial; matches both the source account and the destination of a transfer, archived accounts included; filters.account echoes the account actually used), category (categoryId or name), uncategorized=true (only rows with no category; overrides category), tag (tagId or tag name, exact case-insensitive else partial: only rows carrying that tag), status, type, from/to (inclusive ISO dates), minAmount/maxAmount (major units, compared against the absolute amount, converted with a 2-decimal exponent exactly as the UI does). page/pageSize (pageSize up to 200, the UI uses 50). Each row has date, description, merchant, raw description, notes, category, tags (id and name), account, transfer target account (transfers only), status, type, signed amount in integer minor units (negative = money out of the source account) with its currency. total is the count of every row matching the filters, not just this page. Rows of every status are returned unless status is set; rejected and pending rows do not count toward balances. Sums are computed here, so never add rows up yourself: pageSums = signed sum of this page's rows per currency, with the row count; totalSums = signed sum of EVERY row matching the filters (all pages), per currency with its count, computed by the database. Both are stored signed amounts (expenses and outgoing transfers negative, income positive) and mix whatever types and statuses the filters let through — filter by type and status (e.g. type=expense) for a spending total; an incoming transfer matched through an account filter keeps the source account's negative sign.",
    requiredScope: "finance:read",
    input: z.object({
      q: z.string().max(200).optional().describe("substring of description, merchant or raw description"),
      text: z.string().max(200).optional().describe("alias of q, kept for older callers"),
      accountId: uuid.optional(),
      account: z.string().max(150).optional().describe("account name (exact, else partial match)"),
      categoryId: uuid.optional(),
      category: z.string().max(150).optional().describe("category name (exact, else partial match)"),
      uncategorized: z.boolean().optional().describe("true = only transactions without a category"),
      tagId: uuid.optional(),
      tag: z.string().max(60).optional().describe("tag name (exact, else partial match)"),
      status: transactionStatusSchema.optional(),
      type: transactionTypeSchema.optional(),
      from: isoDateSchema.optional(),
      to: isoDateSchema.optional(),
      minAmount: z.number().nonnegative().optional().describe("major units, absolute amount"),
      maxAmount: z.number().nonnegative().optional().describe("major units, absolute amount"),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(200).optional(),
      limit: z.number().int().min(1).max(200).optional().describe("alias of pageSize"),
    }),
    async execute(ctx, args) {
      const account = args.accountId
        ? null
        : args.account
          ? await findAccountByName(ctx.userId, args.account)
          : null;
      const accountId = args.accountId ?? account?.id;
      const categoryId = args.uncategorized
        ? undefined
        : (args.categoryId ?? (args.category ? (await findCategoryByName(ctx.userId, args.category)).id : undefined));
      const tag = args.tagId ? null : args.tag ? await resolveNamedTag(ctx.userId, args.tag) : null;
      const tagId = args.tagId ?? tag?.id;
      const pageSize = args.pageSize ?? args.limit ?? 50;
      const filters = {
        q: args.q ?? args.text,
        accountId,
        categoryId,
        tagId,
        uncategorized: args.uncategorized,
        status: args.status,
        type: args.type,
        from: args.from,
        to: args.to,
        minAmount: args.minAmount,
        maxAmount: args.maxAmount,
      };
      const [{ items, total, page }, totals] = await Promise.all([
        listTransactions(ctx.userId, { ...filters, page: args.page, pageSize }),
        sumTransactions(ctx.userId, filters),
      ]);
      const rows = items.map((t) => ({
        id: t.id,
        date: t.date,
        description: t.description,
        merchant: t.merchant,
        rawDescription: t.rawDescription,
        notes: t.notes,
        category: t.category ? { id: t.category.id, name: t.category.name } : null,
        tags: t.tags.map((x) => ({ id: x.id, name: x.name })),
        account: t.account ? { id: t.account.id, name: t.account.name, type: t.account.type } : null,
        transferAccount: t.transferAccount ? { id: t.transferAccount.id, name: t.transferAccount.name } : null,
        status: t.status,
        type: t.type,
        amountMinor: t.amountMinor,
        currency: t.currencyCode,
      }));
      const pageCount = Math.max(1, Math.ceil(total / pageSize));
      const pageSums = new Map<string, { currency: string; sumMinor: number; count: number }>();
      for (const row of rows) {
        const entry = pageSums.get(row.currency) ?? { currency: row.currency, sumMinor: 0, count: 0 };
        entry.sumMinor += row.amountMinor;
        entry.count += 1;
        pageSums.set(row.currency, entry);
      }
      return {
        forModel: {
          total,
          page,
          pageSize,
          pageCount,
          hasMore: page < pageCount,
          filters: {
            q: filters.q ?? null,
            accountId: accountId ?? null,
            account: account?.name ?? null,
            categoryId: categoryId ?? null,
            tagId: tagId ?? null,
            tag: tag?.name ?? null,
            uncategorized: args.uncategorized ?? false,
            status: args.status ?? null,
            type: args.type ?? null,
            from: args.from ?? null,
            to: args.to ?? null,
            minAmount: args.minAmount ?? null,
            maxAmount: args.maxAmount ?? null,
          },
          pageSums: [...pageSums.values()],
          totalSums: totals.map((t) => ({ currency: t.currencyCode, sumMinor: t.sumMinor, count: t.count })),
          transactions: rows,
        },
      };
    },
  }),

  read({
    name: "get_transaction",
    title: "Get transaction",
    description:
      "Everything the transaction detail sheet shows for one transaction id: description, status, date and value date (the bank's settlement date when it differs), signed amount in integer minor units with currency (negative = out of the source account), type, category, tags (id and name), splits (each with category, description and amount in minor units; the sheet shows them when there is more than one), notes, account and transfer destination, raw bank description, narration, external id, extra metadata key/values, the linked bill, suspectedDuplicateOf (on an excluded legacy row: the Open Finance row that replaced it when the sync found the two were the same movement; on older rows: the import-time duplicate hint), and the source: 'Open Finance sync (<provider>)' when an Open Finance sync created it (metadata open_finance.provider), 'Recurring: <name>' when a recurring rule drafted it, otherwise 'Manual entry' (typed by hand or imported from a file before PRD R10); sourceKind is the same as open_finance, recurring or manual. Since PRD R10 only the Open Finance sync creates transactions, so recurring and manual rows are history from before that rule. Encrypted fields are returned decrypted. Returns error not_found for an unknown or another user's id.",
    requiredScope: "finance:read",
    input: z.object({ id: uuid }),
    async execute(ctx, args) {
      const tx = await getTransaction(ctx.userId, args.id);
      if (!tx) return { forModel: { error: "not_found" } };
      const source = transactionSource(tx);
      return {
        forModel: {
          id: tx.id,
          date: tx.date,
          valueDate: tx.valueDate,
          description: tx.description,
          merchant: tx.merchant,
          amountMinor: tx.amountMinor,
          currency: tx.currencyCode,
          type: tx.type,
          status: tx.status,
          countsTowardBalance: ["imported", "reviewed", "posted"].includes(tx.status),
          category: tx.category ? { id: tx.category.id, name: tx.category.name } : null,
          tags: tx.tags.map((x) => ({ id: x.id, name: x.name })),
          account: tx.account ? { id: tx.account.id, name: tx.account.name, type: tx.account.type } : null,
          transferAccount: tx.transferAccount ? { id: tx.transferAccount.id, name: tx.transferAccount.name } : null,
          splits: tx.splits.map((split) => ({
            id: split.id,
            amountMinor: split.amountMinor,
            description: split.description,
            category: split.category ? { id: split.category.id, name: split.category.name } : null,
          })),
          notes: tx.notes,
          rawDescription: tx.rawDescription,
          narration: tx.narration,
          externalId: tx.externalId,
          metadata: tx.metadata.map((m) => ({ key: m.key, value: m.value })),
          source: source.label,
          sourceKind: source.kind,
          recurringTransaction: tx.recurringTransaction
            ? { id: tx.recurringTransaction.id, name: tx.recurringTransaction.name }
            : null,
          bill: tx.bill ? { id: tx.bill.id, name: tx.bill.name } : null,
          suspectedDuplicateOf: tx.suspectedDuplicateOf
            ? {
                id: tx.suspectedDuplicateOf.id,
                description: tx.suspectedDuplicateOf.description,
                date: tx.suspectedDuplicateOf.date,
                amountMinor: tx.suspectedDuplicateOf.amountMinor,
                status: tx.suspectedDuplicateOf.status,
              }
            : null,
          createdAt: iso(tx.createdAt),
          updatedAt: iso(tx.updatedAt),
        },
      };
    },
  }),

  /* ── rules ─────────────────────────────────────────────────────────────── */

  read({
    name: "get_rule_suggestions",
    title: "Rule suggestions",
    description:
      "Rule suggestions shown on the Automations page and counted in the Overview's 'Needs you' row. Method: take the 500 most recent non-rejected, non-deleted transactions; extract a merchant token from each description (lower-cased, bank prefixes and noise stripped, e.g. 'UPI-SWIGGY-...' → 'swiggy'); keep tokens seen at least 3 times; suggest the category most often used on that token's categorised transactions (null when none is categorised); keep only tokens that also appear in an uncategorised transaction among those 500; return the top 5 by occurrences. occurrences counts all 500 scanned transactions. Nothing is created — use propose_rule / create_rule to act on one.",
    requiredScope: "rules:read",
    input: z.object({}),
    async execute(ctx) {
      const [suggestions, categories] = await Promise.all([
        getRuleSuggestions(ctx.userId),
        listCategories(ctx.userId),
      ]);
      const names = new Map(categories.map((c) => [c.id, c.name]));
      return {
        forModel: {
          suggestions: suggestions.map((s) => ({
            token: s.token,
            occurrences: s.occurrences,
            suggestedCategoryId: s.suggestedCategoryId,
            suggestedCategory: s.suggestedCategoryId ? (names.get(s.suggestedCategoryId) ?? null) : null,
          })),
        },
      };
    },
  }),

  read({
    name: "list_rules",
    title: "List rules",
    description:
      "Every automation rule, as the Automations page lists them (ordered by priority, then name). Each has name, description, active/paused, runOnImport (runs automatically on the rows each Open Finance sync creates), matchAll (true = every condition must match, AND; false = any, OR), priority (lower runs first), conditions and actions with their stored values and a human label (account, category, bill and budget ids resolved to names; amount values are stored in integer minor units and compared against the absolute transaction amount), and the last run (matched = transactions the conditions selected, applied = transactions actually changed, error, start time).",
    requiredScope: "rules:read",
    input: z.object({}),
    async execute(ctx) {
      const [rules, settings, accounts, categories, bills, budgets, archivedBudgets, tags] = await Promise.all([
        listRules(ctx.userId),
        getUserSettings(ctx.userId),
        listAccounts(ctx.userId),
        listCategories(ctx.userId),
        listBills(ctx.userId),
        listBudgetsWithProgress(ctx.userId),
        listArchivedBudgets(ctx.userId),
        listTags(ctx.userId),
      ]);
      const tagName = new Map(tags.map((t) => [t.id, t.name]));
      const accountName = new Map(accounts.map((a) => [a.id, a.name]));
      const categoryName = new Map(categories.map((c) => [c.id, c.name]));
      const billName = new Map(bills.map((b) => [b.bill.id, b.bill.name]));
      const budgetName = new Map([...budgets, ...archivedBudgets].map((b) => [b.id, b.name]));
      const money = (value: string) => {
        const n = Number(value);
        return Number.isFinite(n) ? formatMoney(n, settings.currencyCode, { locale: settings.locale }) : `"${value}"`;
      };
      const conditionLabel = (field: string, value: string) => {
        const shown =
          field === "account_is"
            ? (accountName.get(value) ?? "a deleted account")
            : field.startsWith("amount_")
              ? money(value)
              : `"${value}"`;
        return `${CONDITION_LABEL[field] ?? field.replaceAll("_", " ")} ${shown}`;
      };
      const actionLabel = (type: string, value: string | null) => {
        switch (type) {
          case "set_category":
            return `categorise as ${value ? (categoryName.get(value) ?? "a deleted category") : "nothing"}`;
          case "rename_merchant":
            return `rename merchant to "${value ?? ""}"`;
          case "mark_reviewed":
            return "mark reviewed (retired: no effect since the review inbox was removed)";
          case "assign_budget":
            return `assign to budget ${value ? (budgetName.get(value) ?? "a deleted budget") : "nothing"}`;
          case "link_bill":
            return `link to bill ${value ? (billName.get(value) ?? "a deleted bill") : "nothing"}`;
          case "add_tag":
            return `add tag ${value ? (tagName.get(value) ?? "a deleted tag") : "nothing"}`;
          default:
            return value ? `${type.replaceAll("_", " ")} "${value}"` : type.replaceAll("_", " ");
        }
      };
      const full = rules.map((r) => {
        const conditions = r.conditions.map((c) => ({ field: c.field, value: c.value, label: conditionLabel(c.field, c.value) }));
        const actions = r.actions.map((a) => ({ type: a.type, value: a.value, label: actionLabel(a.type, a.value) }));
        const run = r.runs[0];
        return {
          id: r.id,
          name: r.name,
          description: r.description,
          isActive: r.isActive,
          runOnImport: r.runOnImport,
          matchAll: r.matchAll,
          priority: r.priority,
          conditions,
          actions,
          summary: `When ${conditions.map((c) => c.label).join(r.matchAll ? " and " : " or ")} - then ${actions.map((a) => a.label).join(", ")}`,
          lastRun: run
            ? {
                trigger: run.trigger,
                matched: run.matchedCount,
                applied: run.appliedCount,
                error: run.error,
                startedAt: iso(run.startedAt),
              }
            : null,
        };
      });
      return {
        forModel: { currency: settings.currencyCode, rules: full },
      };
    },
  }),

  read({
    name: "get_rule_runs",
    title: "Rule runs",
    description:
      "Recent rule executions, newest first (the Automations page shows 8; default 20, up to 200): rule name (null when the rule was deleted), trigger (manual; import = run by an Open Finance sync on the rows it created; test), matched (transactions the conditions selected), applied (transactions actually changed — a match already in the target state is not re-applied), error, start and finish time.",
    requiredScope: "rules:read",
    input: z.object({ limit: z.number().int().min(1).max(200).default(20) }),
    async execute(ctx, args) {
      const runs = await listRuleRuns(ctx.userId, args.limit);
      return {
        forModel: {
          runs: runs.map((run) => ({
            id: run.id,
            ruleId: run.ruleId,
            rule: run.rule?.name ?? null,
            trigger: run.trigger,
            matched: run.matchedCount,
            applied: run.appliedCount,
            error: run.error,
            startedAt: iso(run.startedAt),
            finishedAt: iso(run.finishedAt),
          })),
        },
      };
    },
  }),

  /* ── accounts ──────────────────────────────────────────────────────────── */

  read({
    name: "get_accounts",
    title: "Accounts",
    description:
      "The Accounts page. Each account has type (asset = bank, cash, wallet, investment, credit_card, liability), institution, masked number, current balance in integer minor units in the account's own currency (opening balance + every imported/reviewed/posted transaction on it + incoming transfers; a credit card's negative balance is what is owed), credit limit (cards) or original principal (liabilities), includeInNetWorth, isArchived and isSavings (money set aside: out of the spendable position, safe-to-spend and the forecast, still in net worth). Archived accounts are left out unless includeArchived is true. netWorth is the page header: over non-archived accounts in the user's default currency with includeInNetWorth on, assets = sum of positive balances, liabilities = sum of negative balances (as a positive figure), netWorth = assets − liabilities; foreign-currency accounts are listed but excluded from it, never converted. subtotalsByType sums each type's non-archived balances as the page does.",
    requiredScope: "finance:read",
    input: z.object({ includeArchived: z.boolean().default(false) }),
    async execute(ctx, args) {
      const [all, netWorth] = await Promise.all([listAccounts(ctx.userId), getNetWorthSummary(ctx.userId)]);
      const accounts = args.includeArchived ? all : all.filter((a) => !a.isArchived);
      const rows = accounts.map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
        institution: a.institution,
        accountNumberMask: a.accountNumberMask,
        balanceMinor: a.currentBalanceMinor,
        currency: a.currencyCode,
        limitMinor: a.limitMinor,
        limitKind: a.limitMinor === null ? null : a.type === "credit_card" ? "credit_limit" : "principal",
        includeInNetWorth: a.includeInNetWorth,
        isArchived: a.isArchived,
        isSavings: a.isSavings,
        countsInNetWorthTotal:
          !a.isArchived && a.includeInNetWorth && a.currencyCode === netWorth.currencyCode,
      }));
      const subtotals = new Map<string, { type: string; currency: string; balanceMinor: number }>();
      for (const a of all.filter((x) => !x.isArchived)) {
        const key = `${a.type}:${a.currencyCode}`;
        const entry = subtotals.get(key) ?? { type: a.type, currency: a.currencyCode, balanceMinor: 0 };
        entry.balanceMinor += a.currentBalanceMinor;
        subtotals.set(key, entry);
      }
      return {
        forModel: {
          netWorth: {
            currency: netWorth.currencyCode,
            netWorthMinor: netWorth.netWorthMinor,
            assetsMinor: netWorth.assetsMinor,
            liabilitiesMinor: netWorth.liabilitiesMinor,
          },
          subtotalsByType: [...subtotals.values()],
          accounts: rows,
        },
      };
    },
  }),

  read({
    name: "get_account",
    title: "Account detail",
    description:
      "The account detail page for one account id: name, type, currency, institution, masked number, notes, current balance (minor units; opening balance + its ledger transactions + incoming transfers), opening balance and its date, limit (credit limit for a card, original principal for a liability), includeInNetWorth, isArchived, and the 25 most recent transactions touching it (as source or as transfer destination, every status). For an incoming transfer effectiveAmountMinor is the amount with the sign flipped, i.e. the effect on THIS account, exactly as the page shows it; amountMinor is the stored amount from the source account's side. For a full, filterable history call search_transactions with this accountId. Returns error not_found for an unknown or another user's id.",
    requiredScope: "finance:read",
    input: z.object({ accountId: uuid }),
    async execute(ctx, args) {
      const account = await getAccount(ctx.userId, args.accountId);
      if (!account) return { forModel: { error: "not_found" } };
      const recent = await getAccountTransactions(ctx.userId, account.id, 25);
      return {
        forModel: {
          id: account.id,
          name: account.name,
          type: account.type,
          currency: account.currencyCode,
          institution: account.institution,
          accountNumberMask: account.accountNumberMask,
          notes: account.notes,
          balanceMinor: account.currentBalanceMinor,
          openingBalanceMinor: account.openingBalanceMinor,
          openingBalanceDate: account.openingBalanceDate,
          limitMinor: account.limitMinor,
          limitKind: account.limitMinor === null ? null : account.type === "credit_card" ? "credit_limit" : "principal",
          includeInNetWorth: account.includeInNetWorth,
          isArchived: account.isArchived,
          recentTransactions: recent.map((tx) => {
            const incoming = tx.type === "transfer" && tx.transferAccountId === account.id;
            return {
              id: tx.id,
              date: tx.date,
              description: tx.description,
              merchant: tx.merchant,
              type: tx.type,
              status: tx.status,
              category: tx.category?.name ?? null,
              direction: tx.type === "transfer" ? (incoming ? "incoming" : "outgoing") : null,
              counterpartAccount:
                tx.type === "transfer" ? (incoming ? (tx.account?.name ?? null) : (tx.transferAccount?.name ?? null)) : null,
              amountMinor: tx.amountMinor,
              effectiveAmountMinor: incoming ? -tx.amountMinor : tx.amountMinor,
              currency: tx.currencyCode,
            };
          }),
        },
      };
    },
  }),

  read({
    name: "get_account_balance_history",
    title: "Account balance history",
    description:
      "The balance chart on the account detail page: one stored daily snapshot per date (date, balance in minor units, currency) for one account, oldest first, over the last `months` months (default 4, like the page). Snapshots are written whenever the account's balance is recomputed (a transaction lands, a balance is recorded), so days without activity have no point — the balance carries over from the previous point. Returns error not_found for an unknown or another user's id.",
    requiredScope: "finance:read",
    input: z.object({ accountId: uuid, months: z.number().int().min(1).max(60).default(4) }),
    async execute(ctx, args) {
      const account = await getAccount(ctx.userId, args.accountId);
      if (!account) return { forModel: { error: "not_found" } };
      const history = await getAccountBalanceHistory(ctx.userId, account.id, args.months);
      return {
        forModel: {
          account: { id: account.id, name: account.name, currency: account.currencyCode },
          months: args.months,
          points: history.map((h) => ({ date: h.date, balanceMinor: h.balanceMinor, currency: h.currencyCode })),
        },
      };
    },
  }),

  /* ── reports / patterns ────────────────────────────────────────────────── */

  read({
    name: "get_cash_flow",
    title: "Cash flow",
    description: `Recorded daily cash flow over the last N days (default 30), from the day N days ago through today, one point per calendar day, so days=N gives N+1 points (days with nothing are zero). Only income and expense transactions in the user's default currency count (transfers, adjustments and opening balances are excluded; other currencies are excluded, not converted). ${LEDGER_STATUSES_NOTE} Per day: inflowMinor = sum of positive amounts, outflowMinor = sum of negative amounts as a positive figure (so an expense refund counts as inflow), netMinor = inflow − outflow. The totals add the daily points.`,
    requiredScope: "finance:read",
    input: z.object({ days: z.number().int().min(7).max(365).default(30) }),
    async execute(ctx, args) {
      const [points, settings] = await Promise.all([
        getRecentCashflow(ctx.userId, args.days),
        getUserSettings(ctx.userId),
      ]);
      const inflow = points.reduce((s, p) => s + p.inflowMinor, 0);
      const outflow = points.reduce((s, p) => s + p.outflowMinor, 0);
      return {
        forModel: {
          days: args.days,
          from: points[0]?.date ?? null,
          to: points.at(-1)?.date ?? null,
          currency: settings.currencyCode,
          inflowMinor: inflow,
          outflowMinor: outflow,
          netMinor: inflow - outflow,
          points,
        },
      };
    },
  }),

  read({
    name: "get_net_worth_series",
    title: "Net worth over time",
    description:
      "The net worth chart on the Patterns page (the page uses 8 months; default 8). Built from stored daily account balance snapshots since `months` months ago, for accounts in the default currency with includeInNetWorth on — archived accounts included, since their history is real. For each date on which any account has a snapshot, every account's latest known balance up to that date is carried forward and summed (negative balances such as card debt subtract). The headline net worth in get_accounts uses current balances of non-archived accounts only, so the last point can differ from it.",
    requiredScope: "finance:read",
    input: z.object({ months: z.number().int().min(1).max(60).default(8) }),
    async execute(ctx, args) {
      const [points, settings] = await Promise.all([
        getNetWorthSeries(ctx.userId, args.months),
        getUserSettings(ctx.userId),
      ]);
      return { forModel: { currency: settings.currencyCode, months: args.months, points } };
    },
  }),

  read({
    name: "get_monthly_flows",
    title: "Monthly income and expense",
    description: `The 'Your rhythm' chart on the Patterns page (the page uses 8 months; default 8): per calendar month from the start of the month \`months − 1\` months ago through today, incomeMinor = sum of positive income transactions, expenseMinor = sum of negative expense transactions as a positive figure, netMinor = income − expense. Default currency only; transfers excluded. ${LEDGER_STATUSES_NOTE} Months with no qualifying transaction are omitted. The current month is partial.`,
    requiredScope: "finance:read",
    input: z.object({ months: z.number().int().min(1).max(60).default(8) }),
    async execute(ctx, args) {
      const [flows, settings] = await Promise.all([
        getMonthlyFlows(ctx.userId, args.months),
        getUserSettings(ctx.userId),
      ]);
      return { forModel: { currency: settings.currencyCode, months: args.months, flows } };
    },
  }),

  read({
    name: "get_patterns",
    title: "Spending patterns",
    description: `The figures on the Patterns page, as computed by the patterns view. Default currency only; ${LEDGER_STATUSES_NOTE} keptMonths/ofMonths: over the months with activity among the last 6 calendar months (current month included), how many had net (income − expense) ≥ 0 — the page reads this as 'You've kept money in X of the last Y months'. avgSavingsRatePct: the average, over those months that had income, of (income − expense) / income, ×100 and rounded (0 when no month had income) — each month weighs the same, so it differs from the year rate (pooled over the calendar year); see get_methodology reports.savingsRates. thisMonthSpendMinor / lastMonthSpendMinor: total expense this calendar month vs last (expense transactions only, refunds not netted), and spendDeltaMinor = this − last. whereItGoes (the 'Where it goes' bars): this month's spending per category, largest first. drift ('What's shifting'): per category, this month vs last month, sorted by absolute change — currentMinor, priorMinor, deltaMinor = current − prior, deltaPct = round(delta / prior × 100) (null when there was no prior spend), isNew when there was no prior spend; categories spent last month but not this month appear with current 0 and −100%. topCategory: this month's biggest category and its share of this month's spend.`,
    requiredScope: "finance:read",
    input: z.object({}),
    async execute(ctx) {
      const [patterns, settings] = await Promise.all([
        getPatternsView(ctx.userId),
        getUserSettings(ctx.userId),
      ]);
      const rhythmRead =
        patterns.ofMonths === 0
          ? "Not enough history yet to read your rhythm."
          : patterns.keptMonths === patterns.ofMonths
            ? `You've kept money every one of the last ${patterns.ofMonths} months.`
            : `You've kept money in ${patterns.keptMonths} of the last ${patterns.ofMonths} months.`;
      const strip = ({ key, name, currentMinor, priorMinor, deltaMinor, deltaPct, isNew }: (typeof patterns.drift)[number]) => ({
        key,
        name,
        currentMinor,
        priorMinor,
        deltaMinor,
        deltaPct,
        isNew,
      });
      return {
        forModel: {
          currency: settings.currencyCode,
          month: monthLabel(todayIso()),
          rhythmRead,
          keptMonths: patterns.keptMonths,
          ofMonths: patterns.ofMonths,
          avgSavingsRatePct: patterns.avgSavingsRatePct,
          thisMonthSpendMinor: patterns.thisMonthSpendMinor,
          lastMonthSpendMinor: patterns.lastMonthSpendMinor,
          spendDeltaMinor: patterns.thisMonthSpendMinor - patterns.lastMonthSpendMinor,
          topCategory: patterns.topCategory,
          whereItGoes: patterns.drift
            .filter((d) => d.currentMinor > 0)
            .sort((a, b) => b.currentMinor - a.currentMinor)
            .map((d) => ({ name: d.name, spentMinor: d.currentMinor })),
          drift: patterns.drift.map(strip),
        },
      };
    },
  }),

  read({
    name: "get_financial_year_summary",
    title: "Year summary",
    description: `The year panel on the Patterns page ('Earned / Spent / Saved'). The year is the current calendar year, January to December (label "2026"). incomeMinor = sum of positive income transactions, expenseMinor = sum of negative expense transactions as a positive figure, netMinor (Saved) = income − expense, savingsRatePct = round(net / income × 100), 0 when there is no income. Default currency only; transfers excluded. ${LEDGER_STATUSES_NOTE} The year-to-date is partial until the year ends.`,
    requiredScope: "finance:read",
    input: z.object({}),
    async execute(ctx) {
      const [settings, year] = await Promise.all([getUserSettings(ctx.userId), getYearSummary(ctx.userId)]);
      return { forModel: { currency: settings.currencyCode, ...year } };
    },
  }),

  /* ── plan: bills, recurring, budgets, goals ────────────────────────────── */

  read({
    name: "get_bills",
    title: "Bills",
    description:
      "The Bills page: every tracked bill, active and inactive, ordered by next due date. recurrence is weekly|monthly|quarterly|yearly, or once for a one-off payment due on its next due date; a one-off bill that was paid is completed and no longer listed (here or anywhere), and so is a bill whose last payment was made. remainingPayments is how many payments are left, the one on the next due date included (null = repeats with no end). Each has name, direction (payable = money out; receivable = money in such as a salary or an invoice, projected as income and settled by an incoming row), expected amount (integer minor units, positive) and currency, recurrence, amountStrategy (fixed: the forecast projects the typed amount; variable: it prefers the sum of the transactions linked as the bill's latest payment and falls back to the typed amount), due day, next due date, lastPaidDate and lastPaidTransactionId, active flag, account, category, notes, state and daysUntilDue (next due date − today; negative when late). state: inactive when paused; overdue when the next due date is before today; due_soon within 7 days; otherwise upcoming. autoPayText is the bill's auto-pay (null when off): an automation rule (description contains <text> → link_bill) that runs on every Open Finance import and marks the occurrence paid with the matching row (see list_rules). lastPaidDate is written only when an occurrence is marked paid — by 'Mark paid' (mark_bill_paid) or by a link_bill rule — and records the date of the latest ledger row linked as its payment (lastPaidTransactionId is that row). Since PRD R10 a bill can only be marked paid by linking the transaction(s) that paid it; paidEvidence is transaction then, and marked_only for bills marked paid without a row before that rule (null when never paid). It is not proof a payment left an account unless paidEvidence is transaction. Nothing else changes it. For the forecast's view of what is still to pay see get_projected_commitments.",
    requiredScope: "finance:read",
    input: z.object({}),
    async execute(ctx) {
      const [bills, autoPay] = await Promise.all([listBills(ctx.userId), listBillAutoPayTexts(ctx.userId)]);
      const rows = bills.map(({ bill, state, daysUntilDue }) => ({
        id: bill.id,
        name: bill.name,
        direction: bill.direction,
        expectedAmountMinor: bill.expectedAmountMinor,
        currency: bill.currencyCode,
        recurrence: bill.recurrence,
        remainingPayments: bill.remainingPayments,
        amountStrategy: bill.amountStrategy,
        dueDay: bill.dueDay,
        nextDueDate: bill.nextDueDate,
        lastPaidDate: bill.lastPaidDate,
        lastPaidTransactionId: bill.lastPaidTransactionId,
        paidEvidence: bill.lastPaidDate === null ? null : bill.lastPaidTransactionId ? "transaction" : "marked_only",
        isActive: bill.isActive,
        account: bill.account ? { id: bill.account.id, name: bill.account.name } : null,
        category: bill.category ? { id: bill.category.id, name: bill.category.name } : null,
        autoPayText: autoPay.get(bill.id) ?? null,
        notes: bill.notes,
        state,
        daysUntilDue,
      }));
      return {
        forModel: { bills: rows },
      };
    },
  }),

  read({
    name: "get_recurring_transactions",
    title: "Recurring",
    description:
      "The Recurring page: every recurring rule, active and paused, ordered by next run date. Each has name, type (income, expense or transfer), account, transfer destination account (transfers), category, description used for the drafted transaction, signed amount in integer minor units (negative = money out) with currency, interval, next run date, last run date and active flag. A rule is a projection: it never creates a transaction (only the Open Finance sync does, PRD R10); when its date passes, a background job rolls nextRunDate forward. occurrences (active income/expense rules only) reconciles each recent occurrence with the ledger (PRD R2/R3/§14): occurrenceDate, status SETTLED (settledBy: transactionId, date, amountMinor, method persisted | explicit_link = the row was drafted from or linked to the rule | auto = the only row on the rule's account in the same direction within the date window and ±20% of the amount), NEEDS_REVIEW (candidateTransactionIds: several rows fit, none chosen), EXPECTED (not arrived, date today or later), LATE (past its date, inside the window; the forecast still carries it, on today, at MEDIUM) or MISSED (past the window; no longer projected). duplicateSuspectIds are further ledger rows that look like the same settled occurrence. A SETTLED or NEEDS_REVIEW occurrence is not projected again: the money is already in the balance. Card installment plans shown on the same page are covered by the finance tools.",
    requiredScope: "finance:read",
    input: z.object({ includeInactive: z.boolean().default(true) }),
    async execute(ctx, args) {
      const [items, accounts, { reconciliation }] = await Promise.all([
        listRecurring(ctx.userId),
        listAccounts(ctx.userId),
        loadRecurringReconciliation(ctx.userId),
      ]);
      const accountName = new Map(accounts.map((a) => [a.id, a.name]));
      const rows = items
        .filter((r) => args.includeInactive || r.isActive)
        .map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type,
          account: { id: r.account.id, name: r.account.name },
          transferAccount: r.transferAccountId
            ? { id: r.transferAccountId, name: accountName.get(r.transferAccountId) ?? null }
            : null,
          category: r.category ? { id: r.category.id, name: r.category.name } : null,
          description: r.description,
          amountMinor: r.amountMinor,
          currency: r.currencyCode,
          interval: r.interval,
          nextRunDate: r.nextRunDate,
          lastRunDate: r.lastRunDate,
          isActive: r.isActive,
          occurrences: reconciliation.occurrences
            .filter((occurrence) => occurrence.ruleId === r.id)
            .map((occurrence) => ({
              occurrenceDate: occurrence.occurrenceDate,
              status: occurrence.status,
              settledBy: occurrence.settledBy ?? null,
              candidateTransactionIds: occurrence.candidateTransactionIds,
              duplicateSuspectIds: occurrence.duplicateSuspectIds,
              reasons: occurrence.reasons,
            })),
        }));
      return {
        forModel: { recurring: rows },
      };
    },
  }),

  read({
    name: "get_budgets",
    title: "Budget progress",
    description:
      "The Budgets page for the current month (or the month containing `month`): every non-archived budget with its categories, paidWith ('Cash' or the card's name — how it is paid, set by the user; decides when the forecast takes it out of cash), planned amount for the month (the month's own period, or else the latest earlier one carried forward — the same rule as the forecast's budget consumption; carriedFrom names that earlier month, null when set for this month; 0 and hasPeriod false only when no amount was ever set up to that month), spent, remaining = planned − spent (negative when over), ratio = spent / planned (null when planned is 0 but there is spending), isOver (remaining < 0) and isNearLimit (not over and ratio ≥ 0.9). spent = sum of negative expense transactions (as a positive figure) dated inside the month, in the budget's categories, in the budget period's currency (the default currency when none was set), in a ledger status (imported, reviewed, posted); income and refunds in those categories do not reduce it. Amounts stay in each budget's own currency. totals is the page header ('X spent of Y planned'), summed per currency. Archived budgets are in get_archived_budgets; how budgets feed the forecast is in get_budget_forecast.",
    requiredScope: "finance:read",
    input: z.object({ month: isoDateSchema.optional().describe("any date inside the month; default today") }),
    async execute(ctx, args) {
      const monthIso = args.month ?? todayIso();
      const budgets = await listBudgetsWithProgress(ctx.userId, monthIso);
      const rows = budgets.map((b) => ({
        id: b.id,
        name: b.name,
        categories: b.categories.map((c) => ({ id: c.id, name: c.name })),
        plannedMinor: b.plannedMinor,
        spentMinor: b.spentMinor,
        remainingMinor: b.remainingMinor,
        ratio: finiteOrNull(b.ratio),
        isOver: b.isOver,
        isNearLimit: b.isNearLimit,
        currency: b.currencyCode,
        hasPeriod: b.hasPeriod,
        carriedFrom: b.carriedFrom,
        paidWith: b.paidWithLabel,
      }));
      const totals = new Map<string, { currency: string; plannedMinor: number; spentMinor: number }>();
      for (const b of budgets) {
        const entry = totals.get(b.currencyCode) ?? { currency: b.currencyCode, plannedMinor: 0, spentMinor: 0 };
        entry.plannedMinor += b.plannedMinor;
        entry.spentMinor += b.spentMinor;
        totals.set(b.currencyCode, entry);
      }
      return {
        forModel: {
          period: monthLabel(monthIso),
          periodStart: budgets[0]?.periodStart ?? null,
          periodEnd: budgets[0]?.periodEnd ?? null,
          totals: [...totals.values()],
          budgets: rows,
          missingPeriods: budgets.filter((b) => !b.hasPeriod).length,
        },
      };
    },
  }),

  read({
    name: "get_archived_budgets",
    title: "Archived budgets",
    description:
      "Budgets that were archived (the 'Archived' list under the Budgets page), by name. They are excluded from budget progress and the forecast until restored.",
    requiredScope: "finance:read",
    input: z.object({}),
    async execute(ctx) {
      const archived = await listArchivedBudgets(ctx.userId);
      return {
        forModel: {
          budgets: archived.map((b) => ({ id: b.id, name: b.name, archivedSince: iso(b.updatedAt) })),
        },
      };
    },
  }),

  read({
    name: "get_goals",
    title: "Goals",
    description:
      "The Goals page: every savings goal with target and current amount (integer minor units, the goal's own currency), linked account name (null = 'Manual', tracked by hand), target date, achievedAt and createdAt. Derived exactly as the page shows them: ratio = current / target (1 when the target is 0 and there is money, else 0); percent = round(min(1, ratio) × 100); remainingMinor = max(0, target − current); achieved = achievedAt set or ratio ≥ 1; daysUntilTarget = target date − today (negative when past); pace = elapsed share of the timeline from creation to target date (null when undated) — 'where you should be by now'; behindPace = not achieved and ratio < 90% of pace. monthlySaving ('pay yourself first', null when the goal has none): amountMinor and day; blocker (no_account, account_not_savings, account_archived, other_currency: why it is not in the forecast; null when it is); occurrences = recent and upcoming cycles, each with occurrenceDate, window {from,to}, expectedMinor, savedMinor (income rows and transfers into the savings account inside the window, up to today), remainingMinor = max(0, expected − saved), status SAVED (covered), OWED (current cycle, not covered: the remainder is held in the forecast today), EXPECTED (ahead: projected on its date less what arrived early), MISSED (an earlier cycle left uncovered; no longer projected). See create_goal for the full rule.",
    requiredScope: "finance:read",
    input: z.object({}),
    async execute(ctx) {
      const goals = await listGoals(ctx.userId);
      const today = todayIso();
      const plans = new Map(
        (await loadSavingsPlans(ctx.userId, today, addDays(today, 45), ctx.currency)).map((plan) => [plan.goalId, plan]),
      );
      const rows = goals.map((g) => {
        const ratio =
          g.targetAmountMinor > 0 ? g.currentAmountMinor / g.targetAmountMinor : g.currentAmountMinor > 0 ? 1 : 0;
        const achieved = !!g.achievedAt || ratio >= 1;
        const daysUntilTarget = g.targetDate ? daysBetweenIso(today, g.targetDate) : null;
        let pace: number | null = null;
        if (g.targetDate) {
          const total = daysBetweenIso(g.createdAt.toISOString().slice(0, 10), g.targetDate);
          pace = total > 0 ? Math.min(1, Math.max(0, (total - (daysUntilTarget ?? 0)) / total)) : 1;
        }
        return {
          id: g.id,
          name: g.name,
          currentMinor: g.currentAmountMinor,
          targetMinor: g.targetAmountMinor,
          remainingMinor: Math.max(0, g.targetAmountMinor - g.currentAmountMinor),
          ratio,
          percent: Math.round(Math.min(1, ratio) * 100),
          currency: g.currencyCode,
          account: g.account ? { id: g.account.id, name: g.account.name } : null,
          targetDate: g.targetDate,
          daysUntilTarget,
          achieved,
          achievedAt: g.achievedAt,
          createdAt: iso(g.createdAt),
          pace: pace === null ? null : Math.round(pace * 1000) / 1000,
          behindPace: !achieved && pace !== null && ratio < pace * 0.9,
          monthlySaving: plans.has(g.id)
            ? {
                amountMinor: plans.get(g.id)!.monthlyContributionMinor,
                day: plans.get(g.id)!.contributionDay,
                blocker: plans.get(g.id)!.blocker,
                occurrences: plans.get(g.id)!.occurrences,
              }
            : null,
        };
      });
      return {
        forModel: { goals: rows },
      };
    },
  }),

  /* ── settings / system ─────────────────────────────────────────────────── */

  read({
    name: "get_settings",
    title: "Settings",
    description:
      "The user's regional settings: default currency (every report, net worth and patterns figure uses only this currency; other currencies are excluded, not converted), locale (number and date formatting), date format, and country (ISO 3166-1 alpha-2). Country is only recorded; nothing in the app reads it. Year figures (get_financial_year_summary) always use the calendar year. Defaults (BR, BRL, pt-BR, dd MMM yyyy) apply until settings are saved; isDefault says whether that is the case.",
    requiredScope: "finance:read",
    input: z.object({}),
    async execute(ctx) {
      const [settings, saved] = await Promise.all([getUserSettings(ctx.userId), hasSavedSettings(ctx.userId)]);
      return { forModel: { ...settings, isDefault: !saved } };
    },
  }),

  read({
    name: "get_system_health",
    title: "System health",
    description:
      "The System health page (instance-wide, not per user): app version and environment, each self-hosting check (database connection and Postgres version, migrations applied, app URL, file storage writable, background jobs, auth secret, telemetry) with status ok/warn/error and detail, passing count, and every background job with schedule (5-field cron, UTC), last run, last status, last error and duration. The background-jobs check is error when any job's last run failed; warn when jobs are disabled, none are registered, or a job is stale; else ok. A job is stale when it missed a run its own schedule called for: its last run started before the most recent scheduled fire time that is older than a grace of one schedule interval, clamped to 1–12 hours (a half-hourly job after an hour, a daily or monthly one 12 hours after the missed fire time). So a monthly job that ran on the 1st is healthy all month; a job that never ran is not stale. Each job also carries stale.",
    requiredScope: "finance:read",
    input: z.object({}),
    async execute() {
      const health = await getSystemHealth();
      const now = new Date();
      const issues = health.checks.filter((c) => c.status !== "ok").length;
      return {
        forModel: {
          version: health.version,
          environment: health.environment,
          checksPassing: health.checks.length - issues,
          checksTotal: health.checks.length,
          checks: health.checks,
          jobs: health.jobs.map((job) => ({
            name: job.name,
            description: job.description,
            schedule: job.schedule,
            stale: isJobStale(job, now),
            lastRunAt: iso(job.lastRunAt),
            lastStatus: job.lastStatus,
            lastError: job.lastError,
            lastDurationMs: job.lastDurationMs,
          })),
        },
      };
    },
  }),

  /* ── open finance ──────────────────────────────────────────────────────── */

  read({
    name: "get_open_finance_status",
    title: "Open Finance status",
    description:
      "The Open Finance settings page. enabled says whether Pluggy is configured on this instance (PLUGGY_ENABLED plus client id and secret); when false no sync runs. connections: each bank connection with institution, label, provider status and execution status, active flag, dataAgeDays (whole days since the provider last reached the institution — the freshness the user experiences, not our last attempt), consentExpiresAt / consentExpired, lastSyncedAt, last sync status and error, the last run's counts, and its account links. Each link has its id, provider account id, provider type and subtype, provider name, masked number, currency, linkedAccount (" + BRAND_SHORT + " account id and name; null = not linked), linked credit card id, linkMode and linkConfidence (how the link was decided), the decision note, syncedThrough, sync enabled, and the provider's balance (minor units) with when it was observed. syncRuns: the 20 most recent sync runs across connections (trigger, status, start/completion, institution, records seen/created/updated, duplicates, needsReview, skipped, error). linkTargets: the non-archived accounts a link can be pointed at.",
    requiredScope: "finance:read",
    input: z.object({ syncRunLimit: z.number().int().min(1).max(200).default(20) }),
    async execute(ctx, args) {
      const [connections, runs, targets] = await Promise.all([
        listConnections(ctx.userId),
        listSyncRuns(ctx.userId, args.syncRunLimit),
        listLinkTargets(ctx.userId),
      ]);
      const runCounts = (run: (typeof runs)[number]) => ({
        id: run.id,
        connectionId: run.connectionId,
        trigger: run.trigger,
        status: run.status,
        institution: run.institution,
        startedAt: iso(run.startedAt),
        completedAt: iso(run.completedAt),
        seen: run.recordsSeen,
        created: run.recordsCreated,
        updated: run.recordsUpdated,
        duplicates: run.duplicates,
        needsReview: run.needsReview,
        skipped: run.skipped,
        error: run.error,
      });
      return {
        forModel: {
          enabled: isOpenFinanceEnabled(),
          connections: connections.map((connection) => ({
            id: connection.id,
            provider: connection.provider,
            institution: connection.connectorName,
            label: connection.label,
            status: connection.status,
            executionStatus: connection.executionStatus,
            isActive: connection.isActive,
            dataAgeDays: connection.dataAgeDays,
            providerLastUpdatedAt: iso(connection.providerLastUpdatedAt),
            consentExpiresAt: iso(connection.consentExpiresAt),
            consentExpired: connection.consentExpired,
            lastSyncedAt: iso(connection.lastSyncedAt),
            lastSyncStatus: connection.lastSyncStatus,
            lastSyncError: connection.lastSyncError,
            lastRun: connection.lastRun ? runCounts(connection.lastRun) : null,
            accounts: connection.links.map((link) => ({
              linkId: link.id,
              providerAccountId: link.providerAccountId,
              providerType: link.providerType,
              providerSubtype: link.providerSubtype,
              providerName: link.providerName,
              providerNumberMask: link.providerNumberMask,
              currency: link.currencyCode,
              linkedAccount: link.accountId ? { id: link.accountId, name: link.accountName } : null,
              creditCardId: link.creditCardId,
              linkMode: link.linkMode,
              linkConfidence: link.linkConfidence,
              decision: link.linkDecisionNote,
              syncedThrough: link.syncedThrough,
              isSyncEnabled: link.isSyncEnabled,
              providerBalanceMinor: link.providerBalanceMinor,
              providerBalanceObservedAt: iso(link.providerBalanceObservedAt),
            })),
          })),
          syncRuns: runs.map(runCounts),
          linkTargets: targets.map((t) => ({ id: t.id, name: t.name, type: t.type, currency: t.currencyCode })),
        },
      };
    },
  }),
];
