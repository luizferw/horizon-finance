import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { listArchivedCreditCards, listCreditCards } from "@/modules/finance/queries";
import { restoreCreditCard } from "@/modules/finance/mutations";
import { listAccounts } from "@/modules/accounts/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { NewCardDialog } from "./new-card-dialog";
import { EmptyState } from "@/components/horizon/kit";
import { CardPanel, moneyIn } from "@/components/plan/sections";
import { loadCardViews } from "../plan-data";
import { ArchivedList } from "@/components/shared/archived-list";

export const metadata: Metadata = { title: "Cards" };

export default async function CardsPage() {
  const user = await requireUser();
  const [cards, accounts, settings, archivedCards] = await Promise.all([
    listCreditCards(user.id),
    listAccounts(user.id),
    getUserSettings(user.id),
    listArchivedCreditCards(user.id),
  ]);

  // A ledger account of type `credit_card` is not yet a Horizon card: the limit,
  // closing day and due day cannot come from an import. Offer only the accounts
  // that have not been linked to a card record yet.
  const linked = new Set(cards.map((card) => card.accountId));
  const cardAccounts = accounts
    .filter((account) => account.type === "credit_card" && !linked.has(account.id))
    .map((account) => ({
      id: account.id,
      name: account.name,
      currencyCode: account.currencyCode,
      // Carried over so the card form does not ask again for what the ledger
      // account already records.
      institution: account.institution,
      limitMinor: account.limitMinor,
    }));
  const paymentAccounts = accounts
    .filter((account) => ["asset", "cash", "wallet"].includes(account.type))
    .map((account) => ({ id: account.id, name: account.name, currencyCode: account.currencyCode }));

  const money = moneyIn(settings.locale);
  const views = await loadCardViews(user.id);

  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      {views.length === 0 ? (
        <EmptyState
          title="No cards tracked"
          action={
            <NewCardDialog
              cardAccounts={cardAccounts}
              paymentAccounts={paymentAccounts}
              defaultCurrency={settings.currencyCode}
            />
          }
        >
          {cardAccounts.length > 0
            ? `${cardAccounts.map((account) => account.name).join(", ")} already ${cardAccounts.length === 1 ? "carries" : "carry"} balance and history. Add the limit, closing day and due day once — no bank feed knows them — and statements and instalments fill in here.`
            : "Add a credit card to see its limit, statements and instalments here."}
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
            {views.map((card) => (
              <CardPanel key={card.id} card={card} money={money} />
            ))}
          </div>
          <div className="flex justify-center pt-2 lg:justify-start">
            <NewCardDialog
              cardAccounts={cardAccounts}
              paymentAccounts={paymentAccounts}
              defaultCurrency={settings.currencyCode}
            />
          </div>
        </>
      )}

      <ArchivedList
        rows={archivedCards.map((card) => ({ id: card.id, name: card.name }))}
        label="cards"
        restore={restoreCreditCard}
      />
    </div>
  );
}
