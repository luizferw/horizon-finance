import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addDays, todayIso } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { getAccount, getAccountBalanceHistory, getAccountTransactions } from "@/modules/accounts/queries";
import { listConnections } from "@/modules/open-finance/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { formatDayHeading, formatDayMonth, formatMoney } from "@/lib/format";
import {
  BigNumber,
  CategoryAvatar,
  ItemRow,
  Panel,
  PanelLabel,
  ScreenBody,
  ScreenHeader,
} from "@/components/horizon/kit";
import { Marks } from "@/components/horizon/marks";
import { Button } from "@/components/ui/button";
import { RecordBalanceDialog } from "./record-balance-dialog";
import { EditAccountDialog } from "./edit-account-dialog";

export const metadata: Metadata = { title: "Account" };

const TYPE_LABEL: Record<string, string> = {
  asset: "Bank account",
  cash: "Cash",
  wallet: "Wallet",
  credit_card: "Credit card",
  liability: "Loan",
  investment: "Investment",
};

/** Account detail (frame 12): balance with its recent history as marks, then its activity. */
export default async function AccountDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const account = await getAccount(user.id, id);
  if (!account) notFound();

  const [history, recent, settings, connections] = await Promise.all([
    getAccountBalanceHistory(user.id, id),
    getAccountTransactions(user.id, id, 25),
    getUserSettings(user.id),
    listConnections(user.id),
  ]);
  const today = todayIso();
  const money = (minor: number, signed = false) =>
    formatMoney(minor, account.currencyCode, { locale: settings.locale, signDisplay: signed && minor > 0 ? "always" : "auto" });
  const connection = connections.find((c) => c.links.some((link) => link.accountId === account.id));
  const marks = history.slice(-30);

  return (
    <>
      <ScreenHeader
        back={{ href: "/accounts", label: "Accounts" }}
        eyebrow={connection ? `Open Finance · ${connection.connectorName ?? connection.label ?? "bank"}` : TYPE_LABEL[account.type]}
        title={account.name}
      />
      <ScreenBody className="lg:grid lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-3 lg:gap-4">
          <Panel className="gap-2.5">
            <PanelLabel>{account.type === "credit_card" ? "Balance on the card" : "Balance"}</PanelLabel>
            <BigNumber>{money(account.currentBalanceMinor)}</BigNumber>
            {marks.length > 1 ? (
              <Marks
                size="small"
                className="pt-1.5"
                values={marks.map((m) => m.balanceMinor)}
                lit={new Set([marks.length - 1])}
                label={`Balance over the last ${marks.length} recorded days.`}
                startLabel={formatDayMonth(marks[0]!.date)}
                endLabel="Today"
              />
            ) : (
              <p className="text-[13px] font-medium text-ink-3">The balance history builds up as the bank reports it.</p>
            )}
            {account.limitMinor !== null && (
              <p className="text-[13px] font-medium text-ink-3">
                {account.type === "credit_card" ? "Limit" : "Principal"} {money(account.limitMinor)}
                {!account.includeInNetWorth ? " · off net worth" : ""}
                {account.isSavings ? " · savings, not spendable" : ""}
              </p>
            )}
          </Panel>
          <div className="flex flex-wrap gap-2">
            <EditAccountDialog
              account={{
                id: account.id,
                name: account.name,
                currencyCode: account.currencyCode,
                institution: account.institution,
                limitMinor: account.limitMinor,
                includeInNetWorth: account.includeInNetWorth,
                isSavings: account.isSavings,
                isArchived: account.isArchived,
              }}
            />
            <RecordBalanceDialog accountId={account.id} todayIso={today} />
            <Button asChild variant="secondary" size="sm">
              <Link href={`/transactions?accountId=${account.id}`}>All activity</Link>
            </Button>
          </div>
        </div>

        <Panel className="gap-3.5">
          <PanelLabel>This account</PanelLabel>
          {recent.length === 0 ? (
            <p className="text-base text-ink-2">No activity on this account yet.</p>
          ) : (
            <ul className="flex flex-col gap-3.5">
              {recent.map((tx) => {
                // Seen from this account, an incoming transfer is money in.
                const incoming = tx.type === "transfer" && tx.transferAccountId === account.id;
                const shown = incoming ? -tx.amountMinor : tx.amountMinor;
                const day = formatDayHeading(tx.date, today, addDays(today, -1));
                return (
                  <li key={tx.id}>
                    <Link
                      href={`/transactions?focus=${tx.id}&accountId=${account.id}`}
                      className="flex min-h-12 items-center rounded-[14px] outline-none focus-visible:outline-2 focus-visible:outline-ink"
                    >
                      <ItemRow
                        leading={<CategoryAvatar color={tx.type === "transfer" ? null : tx.category?.color} seed={tx.type === "transfer" ? null : tx.category?.name} />}
                        title={tx.merchant ?? tx.description}
                        subtitle={
                          tx.type === "transfer"
                            ? `${day} · ${incoming ? `from ${tx.account?.name ?? "account"}` : `to ${tx.transferAccount?.name ?? "account"}`}`
                            : `${day} · ${tx.category?.name ?? "Uncategorized"}`
                        }
                        value={tx.type === "transfer" ? money(Math.abs(shown)) : money(shown, true)}
                        note={tx.status === "pending" ? "Pending" : tx.status === "rejected" ? "Excluded" : undefined}
                        muted={tx.status === "rejected"}
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </ScreenBody>
    </>
  );
}
