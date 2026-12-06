import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getNetWorthSummary, listAccounts, type AccountRow } from "@/modules/accounts/queries";
import { listConnections } from "@/modules/open-finance/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { todayIso } from "@horizon/domain";
import { formatDayMonth, formatMoney } from "@/lib/format";
import {
  BigNumber,
  EmptyState,
  ItemRow,
  Panel,
  PanelLabel,
  RuleList,
  ScreenBody,
  ScreenHeader,
} from "@/components/horizon/kit";
import { NewAccountDialog } from "./new-account-dialog";

export const metadata: Metadata = { title: "Accounts" };

const GROUPS: Array<{ label: string; types: AccountRow["type"][] }> = [
  { label: "Cash", types: ["asset", "cash", "wallet"] },
  { label: "Investments", types: ["investment"] },
  { label: "Cards", types: ["credit_card"] },
  { label: "Loans", types: ["liability"] },
];

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });

/** "Synced today, 09:27" — when the bank last answered, in the server's time zone. */
function syncedLabel(at: Date, today: string): string {
  const day = at.toLocaleDateString("en-CA");
  return `Synced ${day === today ? "today" : formatDayMonth(day)}, ${clock.format(at)}`;
}

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const [accounts, netWorth, settings, connections] = await Promise.all([
    listAccounts(user.id),
    getNetWorthSummary(user.id),
    getUserSettings(user.id),
    listConnections(user.id),
  ]);
  const currency = netWorth.currencyCode;
  const money = (minor: number, code = currency) => formatMoney(minor, code, { locale: settings.locale });
  const active = accounts.filter((a) => !a.isArchived);
  const archived = accounts.filter((a) => a.isArchived);

  // Which bank connection feeds each account, for "Synced … ago".
  const syncedAt = new Map<string, Date>();
  for (const connection of connections) {
    if (!connection.lastSyncedAt) continue;
    for (const link of connection.links) {
      if (link.accountId) syncedAt.set(link.accountId, connection.lastSyncedAt);
    }
  }
  const today = todayIso();
  const subtitle = (account: AccountRow) => {
    const synced = syncedAt.get(account.id);
    if (synced) return syncedLabel(synced, today);
    if (account.type === "credit_card") return account.limitMinor ? `Limit ${money(account.limitMinor, account.currencyCode)}` : "Card";
    if (!account.includeInNetWorth) return "Off net worth";
    return account.institution ?? "Manual balance";
  };

  const newAccount = <NewAccountDialog defaultCurrency={currency} defaultOpen={params.new === "1"} />;

  return (
    <>
      <ScreenHeader title="Accounts" />
      {active.length === 0 ? (
        <EmptyState title="No accounts yet" action={newAccount}>
          Connect a bank in Settings › Open Finance, or add an account to record its balance by hand.
        </EmptyState>
      ) : (
        <ScreenBody className="lg:grid lg:grid-cols-2 lg:items-start">
          <div className="flex flex-col gap-3 lg:gap-4">
            <Panel className="row-in">
              <PanelLabel>Net worth</PanelLabel>
              <BigNumber>{money(netWorth.netWorthMinor)}</BigNumber>
              <p className="text-base text-ink-2">
                {money(netWorth.assetsMinor)} held · {money(netWorth.liabilitiesMinor)} owed
              </p>
            </Panel>
            {GROUPS.slice(0, 2).map((group) => (
              <AccountGroup key={group.label} label={group.label} accounts={active.filter((a) => group.types.includes(a.type))} subtitle={subtitle} money={money} />
            ))}
          </div>
          <div className="flex flex-col gap-3 lg:gap-4">
            {GROUPS.slice(2).map((group) => (
              <AccountGroup key={group.label} label={group.label} accounts={active.filter((a) => group.types.includes(a.type))} subtitle={subtitle} money={money} />
            ))}
            {archived.length > 0 && (
              <AccountGroup label="Archived" accounts={archived} subtitle={() => "Archived"} money={money} muted />
            )}
            <div className="flex justify-center pt-1 lg:justify-start">{newAccount}</div>
          </div>
        </ScreenBody>
      )}
    </>
  );
}

function AccountGroup({
  label,
  accounts,
  subtitle,
  money,
  muted = false,
}: {
  label: string;
  accounts: AccountRow[];
  subtitle: (account: AccountRow) => string;
  money: (minor: number, code?: string) => string;
  muted?: boolean;
}) {
  if (accounts.length === 0) return null;
  return (
    <Panel>
      <PanelLabel>{label}</PanelLabel>
      <RuleList>
        {accounts.map((account) => (
          <Link
            key={account.id}
            href={`/accounts/${account.id}`}
            className="-mx-2 flex min-h-12 items-center rounded-[14px] px-2 outline-none hover:bg-raised/50 focus-visible:outline-2 focus-visible:outline-ink"
          >
            <ItemRow
              title={account.name}
              subtitle={subtitle(account)}
              value={money(account.currentBalanceMinor, account.currencyCode)}
              muted={muted}
            />
          </Link>
        ))}
      </RuleList>
    </Panel>
  );
}
