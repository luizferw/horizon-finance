"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { addDays } from "@kosh/domain";
import {
  deleteTransaction,
  rejectTransactions,
  restoreTransactions,
  updateTransaction,
} from "@/modules/transactions/mutations";
import { transactionSource } from "@/modules/transactions/source";
import { formatDayHeading, formatMoney, formatMonthName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useIsDesktop } from "@/hooks/use-desktop";
import {
  BigNumber,
  CategoryAvatar,
  ChipRow,
  Dot,
  EmptyState,
  ItemRow,
  KeyValue,
  Panel,
  Rule,
  ScreenHeader,
  SearchGlyph,
  chipClass,
  chipStyle,
  roundButtonClass,
} from "@/components/horizon/kit";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

export interface AccountOption {
  id: string;
  name: string;
  type: string;
  currencyCode: string;
}

interface CategoryOption {
  id: string;
  name: string;
  color: string | null;
}

interface TxRow {
  id: string;
  date: string;
  description: string;
  merchant: string | null;
  notes: string | null;
  amountMinor: number;
  currencyCode: string;
  type: string;
  status: string;
  account: { id: string; name: string; type?: string } | null;
  transferAccount: { id: string; name: string } | null;
  category: { id: string; name: string; color: string | null } | null;
}

interface TxPage {
  items: TxRow[];
  total: number;
  page: number;
  pageSize: number;
  sums?: Array<{ currencyCode: string; sumMinor: number; count: number }>;
}

interface TxDetail extends TxRow {
  rawDescription: string | null;
  importFile: { id: string; fileName: string } | null;
  recurringTransaction: { id: string; name: string } | null;
  metadata: Array<{ id: string; key: string; value: string }>;
}

type Filter = "all" | "spending" | "income" | "cards" | "excluded";

const PAGE_SIZE = 50;

function useDebounced<T>(value: T, delay = 250): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const handle = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(handle);
  }, [value, delay]);
  return debounced;
}


const STATUS_TEXT: Record<string, string> = {
  pending: "Pending at the bank",
  rejected: "Excluded from the ledger",
  posted: "Posted",
  imported: "Posted",
  reviewed: "Posted",
};

/**
 * Activity (frames 03, 04, 13, 17, D2): every row the banks reported, grouped
 * by day, with filter chips, search, and the transaction as a bottom sheet on a
 * phone or a side panel on desktop. Recategorising and Exclude/Restore are the
 * only edits — the bank owns everything else (PRD R10).
 */
export function TransactionsClient({
  today,
  currency,
  locale,
  accounts,
  categories,
  initial,
}: {
  today: string;
  currency: string;
  locale: string;
  accounts: AccountOption[];
  categories: CategoryOption[];
  initial: { status?: string; focus?: string; accountId?: string; type?: string; q?: string };
}) {
  const router = useRouter();
  const desktop = useIsDesktop();
  const cards = accounts.filter((a) => a.type === "credit_card");
  const [filter, setFilter] = React.useState<Filter>(
    initial.status === "rejected"
      ? "excluded"
      : initial.type === "income"
        ? "income"
        : initial.type === "expense"
          ? "spending"
          : initial.accountId && cards.some((c) => c.id === initial.accountId)
            ? "cards"
            : "all",
  );
  // An account picked from elsewhere (an account's "All activity") narrows the
  // list even when it is not a card.
  const [accountId, setAccountId] = React.useState<string | undefined>(initial.accountId);
  const [q, setQ] = React.useState(initial.q ?? "");
  const [searching, setSearching] = React.useState(!!initial.q);
  const [activeId, setActiveId] = React.useState<string | null>(initial.focus ?? null);
  const debouncedQ = useDebounced(q.trim());

  const params = React.useMemo(() => {
    const p = new URLSearchParams();
    if (debouncedQ) p.set("q", debouncedQ);
    if (filter === "spending") p.set("type", "expense");
    if (filter === "income") p.set("type", "income");
    if (filter === "excluded") p.set("status", "rejected");
    if (accountId) p.set("accountId", accountId);
    p.set("pageSize", String(PAGE_SIZE));
    return p.toString();
  }, [debouncedQ, filter, accountId]);

  const query = useInfiniteQuery({
    queryKey: ["transactions", params],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const res = await fetch(`/api/transactions?${params}&page=${pageParam}`);
      if (!res.ok) throw new Error("Failed to load activity");
      return ((await res.json()) as { data: TxPage }).data;
    },
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });

  const items = React.useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data]);
  const firstPage = query.data?.pages[0];
  const yesterday = addDays(today, -1);
  const groups = React.useMemo(() => {
    const out: Array<{ date: string; rows: TxRow[] }> = [];
    for (const tx of items) {
      const last = out[out.length - 1];
      if (last && last.date === tx.date) last.rows.push(tx);
      else out.push({ date: tx.date, rows: [tx] });
    }
    return out;
  }, [items]);

  function choose(next: Filter, cardId?: string) {
    setFilter(next);
    setAccountId(next === "cards" ? cardId : undefined);
    setActiveId(null);
  }

  const money = (minor: number, code: string) =>
    formatMoney(minor, code, { locale, signDisplay: minor > 0 ? "always" : "auto" });

  function rowAmount(tx: TxRow) {
    // A transfer between your own accounts is neither in nor out (PRD R5).
    return tx.type === "transfer"
      ? formatMoney(Math.abs(tx.amountMinor), tx.currencyCode, { locale })
      : money(tx.amountMinor, tx.currencyCode);
  }

  function rowSubtitle(tx: TxRow) {
    if (tx.type === "transfer" && tx.transferAccount) {
      return `${tx.account?.name ?? ""} → ${tx.transferAccount.name}`;
    }
    return [tx.account?.name, tx.category?.name ?? "Uncategorized"].filter(Boolean).join(" · ");
  }

  const searchTotal = firstPage?.sums?.find((s) => s.currencyCode === currency) ?? firstPage?.sums?.[0];

  const searchField = (
    <label className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-raised px-[18px] text-ink-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink lg:w-80 lg:flex-none">
      <SearchGlyph size={14} />
      <span className="sr-only">Search activity</span>
      <input
        value={q}
        autoFocus={searching && !desktop}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search"
        className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-3"
      />
    </label>
  );

  return (
    <>
      {searching && !desktop ? (
        <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
          {searchField}
          <button
            type="button"
            onClick={() => {
              setSearching(false);
              setQ("");
            }}
            className="flex min-h-12 items-center rounded-full px-1 text-base font-medium text-ink-2 hover:text-ink"
          >
            Cancel
          </button>
        </div>
      ) : (
        <ScreenHeader
          title="Activity"
          eyebrow={desktop ? formatMonthName(today) : undefined}
        >
          <div className="hidden lg:flex">{searchField}</div>
          <button
            type="button"
            aria-label="Search activity"
            onClick={() => setSearching(true)}
            className={cn(roundButtonClass, "lg:hidden")}
          >
            <SearchGlyph size={16} />
          </button>
        </ScreenHeader>
      )}

      {!(searching && !desktop && debouncedQ) && (
        <ChipRow label="Filter activity" className="lg:pb-5">
          <button type="button" className={chipClass(filter === "all" && !accountId)} aria-pressed={filter === "all" && !accountId} onClick={() => choose("all")}>
            All
          </button>
          <button type="button" className={chipClass(filter === "spending")} aria-pressed={filter === "spending"} onClick={() => choose("spending")}>
            Spending
          </button>
          <button type="button" className={chipClass(filter === "income")} aria-pressed={filter === "income"} onClick={() => choose("income")}>
            Income
          </button>
          {cards.length === 1 && (
            <button type="button" className={chipClass(filter === "cards")} aria-pressed={filter === "cards"} onClick={() => choose(filter === "cards" ? "all" : "cards", cards[0]!.id)}>
              Cards
            </button>
          )}
          {cards.length > 1 && (
            <DropdownMenu>
              <DropdownMenuTrigger className={chipClass(filter === "cards")}>
                {filter === "cards" ? (cards.find((c) => c.id === accountId)?.name ?? "Cards") : "Cards"}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                {cards.map((card) => (
                  <DropdownMenuItem key={card.id} onSelect={() => choose("cards", card.id)}>
                    {card.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <button type="button" className={chipClass(filter === "excluded")} aria-pressed={filter === "excluded"} onClick={() => choose("excluded")}>
            Excluded
          </button>
          {accountId && filter !== "cards" && (
            <button type="button" className={chipClass(true)} onClick={() => choose("all")} aria-label="Clear the account filter">
              {accounts.find((a) => a.id === accountId)?.name ?? "Account"} ✕
            </button>
          )}
        </ChipRow>
      )}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <div className="min-w-0">
          {debouncedQ && firstPage && (
            <div className="px-4 pb-3 lg:px-0 lg:pb-4">
              <Panel className="gap-3">
                <div className="flex items-center justify-between gap-3 text-[13px] font-medium text-ink-3">
                  <span>
                    {firstPage.total} {firstPage.total === 1 ? "result" : "results"}
                  </span>
                  <span>Total</span>
                </div>
                <KeyValue
                  label={<span className="font-semibold text-ink">“{debouncedQ}”</span>}
                  value={searchTotal ? money(searchTotal.sumMinor, searchTotal.currencyCode) : "—"}
                />
              </Panel>
            </div>
          )}

          {query.isLoading ? (
            <div className="flex flex-col gap-3 px-4 lg:px-0">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-14 rounded-[16px]" />
              ))}
            </div>
          ) : query.isError ? (
            <EmptyState title="Couldn’t load activity" action={<Button variant="secondary" onClick={() => query.refetch()}>Try again</Button>}>
              Check the connection and try again.
            </EmptyState>
          ) : items.length === 0 ? (
            <EmptyState
              title={
                debouncedQ
                  ? `Nothing matches “${debouncedQ}”`
                  : filter === "income"
                    ? "No income yet"
                    : filter === "spending"
                      ? "No spending yet"
                      : filter === "excluded"
                        ? "Nothing excluded"
                        : "No activity yet"
              }
            >
              {debouncedQ
                ? "Try a shorter word or another spelling."
                : filter === "excluded"
                  ? "Rows you exclude from the ledger wait here, ready to restore."
                  : "It shows here as soon as the bank reports it."}
            </EmptyState>
          ) : (
            <div className="flex flex-col gap-[22px] px-5 lg:gap-4 lg:rounded-[24px] lg:bg-card lg:p-3">
              {groups.map((group) => (
                <section key={group.date} className="flex flex-col gap-1">
                  <h2 className="pb-1 text-[13px] font-medium text-ink-3 lg:px-3">
                    {formatDayHeading(group.date, today, yesterday)}
                  </h2>
                  <ul className="flex flex-col">
                    {group.rows.map((tx) => (
                      <li key={tx.id}>
                        <button
                          type="button"
                          onClick={() => setActiveId(tx.id)}
                          aria-current={activeId === tx.id ? "true" : undefined}
                          className={cn(
                            "flex min-h-12 w-full items-center rounded-[16px] py-[7px] text-left outline-none focus-visible:outline-2 focus-visible:outline-ink lg:px-3 lg:py-2 lg:hover:bg-raised/60",
                            desktop && activeId === tx.id && "bg-raised lg:hover:bg-raised",
                          )}
                        >
                          <ItemRow
                            leading={<CategoryAvatar color={tx.type === "transfer" ? null : tx.category?.color} seed={tx.type === "transfer" ? null : tx.category?.name} />}
                            title={tx.merchant ?? tx.description}
                            subtitle={rowSubtitle(tx)}
                            value={rowAmount(tx)}
                            note={tx.status === "pending" ? "Pending" : tx.status === "rejected" ? "Excluded" : undefined}
                            muted={tx.status === "rejected"}
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {query.hasNextPage && (
                <div className="flex justify-center py-2">
                  <Button variant="secondary" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
                    {query.isFetchingNextPage ? "Loading…" : "Show older"}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {desktop && (
          <div className="sticky top-10 hidden lg:block">
            {activeId ? (
              <Panel className="gap-3">
                <TransactionDetail
                  id={activeId}
                  today={today}
                  locale={locale}
                  categories={categories}
                  onChanged={() => {
                    void query.refetch();
                    router.refresh();
                  }}
                  onClose={() => setActiveId(null)}
                />
              </Panel>
            ) : (
              <Panel>
                <p className="text-base text-ink-2">Pick a transaction to see where it came from and recategorise it.</p>
              </Panel>
            )}
          </div>
        )}
      </div>

      {!desktop && (
        <Sheet open={!!activeId} onOpenChange={(open) => !open && setActiveId(null)}>
          <SheetContent side="bottom" showCloseButton={false} className="overflow-y-auto px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+24px)]">
            {activeId && (
              <TransactionDetail
                id={activeId}
                today={today}
                locale={locale}
                categories={categories}
                onChanged={() => {
                  void query.refetch();
                  router.refresh();
                }}
                onClose={() => setActiveId(null)}
                inSheet
              />
            )}
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}

function TransactionDetail({
  id,
  today,
  locale,
  categories,
  onChanged,
  onClose,
  inSheet = false,
}: {
  id: string;
  today: string;
  locale: string;
  categories: CategoryOption[];
  onChanged: () => void;
  onClose: () => void;
  inSheet?: boolean;
}) {
  const [isPending, startTransition] = React.useTransition();
  const [notesDraft, setNotesDraft] = React.useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const { data: tx, refetch } = useQuery({
    queryKey: ["transaction", id],
    queryFn: async () => {
      const res = await fetch(`/api/transactions/${id}`);
      if (!res.ok) throw new Error("Failed to load the transaction");
      return ((await res.json()) as { data: TxDetail }).data;
    },
  });

  function act(action: () => Promise<unknown>, message: string) {
    startTransition(async () => {
      try {
        await action();
        toast.success(message);
        await refetch();
        onChanged();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "That didn’t work");
      }
    });
  }

  const Title = inSheet ? SheetTitle : "h2";
  const Description = inSheet ? SheetDescription : "p";

  if (!tx) {
    return (
      <div className="flex flex-col gap-4 py-2" aria-busy>
        {inSheet && <SheetTitle className="sr-only">Transaction</SheetTitle>}
        <Skeleton className="h-5 w-24 bg-raised" />
        <Skeleton className="h-12 w-48 bg-raised" />
        <Skeleton className="h-32 w-full bg-raised" />
      </div>
    );
  }

  const yesterday = addDays(today, -1);
  const amount =
    tx.type === "transfer"
      ? formatMoney(Math.abs(tx.amountMinor), tx.currencyCode, { locale })
      : formatMoney(tx.amountMinor, tx.currencyCode, { locale, signDisplay: tx.amountMinor > 0 ? "always" : "auto" });
  // The current category first, then the rest, so the selected chip is always in view.
  const ordered = tx.category
    ? [categories.find((c) => c.id === tx.category!.id) ?? tx.category, ...categories.filter((c) => c.id !== tx.category!.id)]
    : categories;
  const excluded = tx.status === "rejected";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <Title className="truncate text-base font-semibold tracking-normal text-ink-2">{tx.merchant ?? tx.description}</Title>
        <BigNumber>{amount}</BigNumber>
        <Description className="text-[13px] font-medium text-ink-3">
          {formatDayHeading(tx.date, today, yesterday)} · {STATUS_TEXT[tx.status] ?? tx.status}
        </Description>
      </div>

      {tx.type !== "transfer" && (
        <div className="flex flex-col gap-2.5">
          <p className="text-[13px] font-medium text-ink-3" id={`category-${tx.id}`}>Category</p>
          <div role="group" aria-labelledby={`category-${tx.id}`} className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:flex-wrap lg:px-0">
            {ordered.map((category) => {
              const selected = tx.category?.id === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  disabled={isPending}
                  aria-pressed={selected}
                  onClick={() =>
                    !selected && act(() => updateTransaction(tx.id, { categoryId: category.id }), `Moved to ${category.name}`)
                  }
                  className={chipClass(selected, true)}
                  style={chipStyle(selected, category.color, category.name)}
                >
                  <Dot color={category.color} seed={category.name} size={8} />
                  {category.name}
                </button>
              );
            })}
            {tx.category && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => act(() => updateTransaction(tx.id, { categoryId: null }), "Category cleared")}
                className={chipClass(false)}
              >
                No category
              </button>
            )}
          </div>
        </div>
      )}

      <div className={cn("flex flex-col gap-3 rounded-[24px] p-[18px]", inSheet ? "bg-raised" : "bg-transparent p-0 lg:border-y lg:border-line lg:rounded-none lg:py-4")}>
        <KeyValue label="Account" value={tx.account?.name ?? "—"} />
        {tx.transferAccount && (
          <>
            <Rule />
            <KeyValue label="To" value={tx.transferAccount.name} />
          </>
        )}
        <Rule />
        <KeyValue label="Source" value={transactionSource(tx).kind === "open_finance" ? "Open Finance" : transactionSource(tx).label} />
        {tx.rawDescription && tx.rawDescription !== tx.description && (
          <>
            <Rule />
            <KeyValue label="Bank text" value={<span className="font-medium text-ink-2">{tx.rawDescription}</span>} />
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`notes-${tx.id}`} className="text-[13px] font-medium text-ink-3">Note</label>
        <Textarea
          id={`notes-${tx.id}`}
          value={notesDraft ?? tx.notes ?? ""}
          onChange={(e) => setNotesDraft(e.target.value)}
          placeholder="Add a note"
          rows={2}
        />
        {notesDraft !== null && notesDraft !== (tx.notes ?? "") && (
          <Button
            className="self-start"
            disabled={isPending}
            onClick={() => act(() => updateTransaction(tx.id, { notes: notesDraft }), "Note saved")}
          >
            Save note
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Excluding keeps the row for provenance but takes it out of balances,
            reports and the forecast; restoring undoes it. */}
        <button
          type="button"
          disabled={isPending}
          className="flex min-h-12 items-center rounded-full text-base font-semibold text-ink-2 hover:text-ink disabled:opacity-40"
          onClick={() =>
            excluded
              ? act(() => restoreTransactions({ ids: [tx.id] }), "Restored to the ledger")
              : act(() => rejectTransactions({ ids: [tx.id] }), "Excluded from the ledger")
          }
        >
          {excluded ? "Restore to ledger" : "Exclude from ledger"}
        </button>
        <button
          type="button"
          disabled={isPending}
          className="flex min-h-12 items-center rounded-full text-base font-semibold text-destructive disabled:opacity-40"
          onClick={() => {
            // Deleting asks for a second tap; the label says what the second tap does.
            if (!confirmDelete) {
              setConfirmDelete(true);
              return;
            }
            act(async () => {
              await deleteTransaction(tx.id);
              onClose();
            }, "Transaction deleted");
          }}
        >
          {confirmDelete ? "Tap again to delete" : "Delete"}
        </button>
      </div>
    </div>
  );
}
