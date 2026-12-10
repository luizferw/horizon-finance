import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { formatDate, formatMoney, formatMonth } from "@/lib/format";
import { getCardStatement, listCardPurchases } from "@/modules/finance/queries";
import { listActiveAccounts } from "@/modules/accounts/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { Panel } from "@/components/horizon/kit";
import {
  ListCard,
  ListItem,
  ListItemActions,
  ListItemContent,
  ListItemDescription,
  ListItemTitle,
  ListItemTrailing,
  ListItemNote,
  ListItemValue,
} from "@/components/horizon/list";
import { EditCardDialog } from "./edit-card-dialog";
import { ArchiveCardButton } from "./archive-card-button";
import { ReconcileCycleDialog } from "./reconcile-cycle-dialog";
import { CardPurchaseList } from "./purchase-list";
import { FlowAmount } from "@/components/horizon/flow-amount";

export const metadata: Metadata = { title: "Card statement" };

const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  closed: "Closed",
  paid: "Paid",
  overdue: "Overdue",
  needs_review: "Needs review",
};

export default async function CardDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const [statement, accounts, purchases, settings] = await Promise.all([
    getCardStatement(user.id, id),
    listActiveAccounts(user.id),
    listCardPurchases(user.id, id),
    getUserSettings(user.id),
  ]);
  if (!statement) notFound();

  const { card, cycles } = statement;
  const money = (minor: number) => formatMoney(minor, card.currencyCode, { locale: settings.locale });
  const paymentAccounts = accounts
    .filter((account) => !account.isArchived && ["asset", "cash", "wallet"].includes(account.type))
    .map((account) => ({ id: account.id, name: account.name }));

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
      <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
        <Panel>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="truncate text-heading text-ink">{card.name}</h2>
            <p className="text-[13px] font-medium text-ink-3">
              {card.issuer ? `${card.issuer} · ` : ""}
              Limit {money(card.creditLimitMinor)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <EditCardDialog
              card={{
                id: card.id,
                name: card.name,
                issuer: card.issuer,
                currencyCode: card.currencyCode,
                creditLimitMinor: card.creditLimitMinor,
                defaultClosingDay: card.defaultClosingDay,
                defaultDueDay: card.defaultDueDay,
                paymentAccountId: card.paymentAccountId,
              }}
              paymentAccounts={paymentAccounts}
            />
            <ArchiveCardButton cardId={card.id} cardName={card.name} />
          </div>
        </Panel>

        {cycles.length === 0 ? (
          <Panel>
            <p className="text-base text-ink-2">
              Nothing posted to this card yet. Statements appear here as soon as it has transactions.
            </p>
          </Panel>
        ) : (
          <ListCard label="Statements">
            {cycles.map((cycle) => {
              const flagged = cycle.status === "overdue" || cycle.status === "needs_review";
              const origin = cycle.isReconciled
                ? "Reconciled"
                : cycle.source === "derived"
                  ? "From transactions"
                  : "Estimated";
              return (
                <ListItem key={cycle.id}>
                  <ListItemContent>
                    <ListItemTitle>{formatMonth(cycle.statementMonth)}</ListItemTitle>
                    <ListItemDescription>
                      Due {formatDate(cycle.dueAt)} · {origin}
                      {cycle.creditsMinor > 0 && ` · ${money(cycle.creditsMinor)} paid or refunded`}
                    </ListItemDescription>
                  </ListItemContent>
                  <ListItemTrailing>
                    <ListItemValue>
                      <FlowAmount signedMinor={-cycle.totalMinor} currencyCode={card.currencyCode} locale={settings.locale} />
                    </ListItemValue>
                    <ListItemNote className={flagged ? "text-destructive" : undefined}>
                      {STATUS_LABEL[cycle.status] ?? cycle.status}
                    </ListItemNote>
                  </ListItemTrailing>
                  {cycle.source === "recorded" && !cycle.isReconciled && (
                    <ListItemActions>
                      <ReconcileCycleDialog
                        cycleId={cycle.id}
                        statementMonth={cycle.statementMonth}
                        currencyCode={card.currencyCode}
                      />
                    </ListItemActions>
                  )}
                </ListItem>
              );
            })}
          </ListCard>
        )}
      </div>

      {purchases.length > 0 && (
        <div className="min-w-0">
          <CardPurchaseList
            currencyCode={card.currencyCode}
            locale={settings.locale}
            purchases={purchases.map((purchase) => ({
              id: purchase.id,
              purchaseDate: purchase.purchaseDate,
              description: purchase.transaction.description,
              merchant: purchase.merchant,
              totalAmountMinor: purchase.totalAmountMinor,
              totalInstallments: purchase.installmentPlans[0]?.totalInstallments ?? null,
            }))}
          />
        </div>
      )}
    </div>
  );
}
