import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getNetWorthSummary, listActiveAccounts, type AccountRow } from "@/modules/accounts/queries";
import { getBalanceGaps, listConnections } from "@/modules/open-finance/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { todayIso } from "@horizon/domain";
import { formatDayMonth, formatMoney } from "@/lib/format";
import {
  BigNumber,
  EmptyState,
  Panel,
  PanelLabel,
  ScreenBody,
  ScreenHeader,
  quietPillClass,
} from "@/components/horizon/kit";
import {
  ListCard,
  ListItem,
  ListItemContent,
  ListItemDescription,
  ListItemLink,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "@/components/horizon/list";
import { NewAccountDialog } from "./new-account-dialog";

export const metadata: Metadata = { title: "Accounts" };

function inGroup(group: { types: AccountRow["type"][]; savings?: boolean }, account: AccountRow) {
  if (!group.types.includes(account.type)) return false;
  return group.savings === undefined || group.savings === account.isSavings;
}

const GROUPS: Array<{ label: string; types: AccountRow["type"][]; savings?: boolean }> = [
  { label: "Cash", types: ["asset", "cash", "wallet"], savings: false },
  // Set aside: out of safe-to-spend and the forecast, still in net worth.
  { label: "Savings", types: ["asset", "cash", "wallet"], savings: true },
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
  const [accounts, netWorth, settings, connections, gaps] = await Promise.all([
    listActiveAccounts(user.id),
    getNetWorthSummary(user.id),
    getUserSettings(user.id),
    listConnections(user.id),
    getBalanceGaps(user.id),
  ]);
  const persistentGaps = gaps.filter((gap) => gap.persistent);
  const currency = netWorth.currencyCode;
  const money = (minor: number, code = currency) => formatMoney(minor, code, { locale: settings.locale });
  const active = accounts;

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
      <ScreenHeader title="Accounts" back={{ href: "/settings", label: "Settings", mobileOnly: true }}>
        {/* A card is an account with a limit and statement days: its screen hangs off Accounts. */}
        <Link href="/plan/cards" className={quietPillClass}>
          Cards
        </Link>
      </ScreenHeader>
      {active.length === 0 ? (
        <EmptyState title="No accounts yet" action={newAccount}>
          Connect a bank in Settings › Open Finance, or add an account to record its balance by hand.
        </EmptyState>
      ) : (
        <ScreenBody className="lg:grid lg:grid-cols-2 lg:items-start">
          <div className="flex flex-col gap-3 lg:gap-4">
            {persistentGaps.length > 0 && (
              <Panel role="status" className="gap-2">
                <PanelLabel>Not adding up</PanelLabel>
                {persistentGaps.map((gap) => (
                  <p key={gap.accountId} className="text-base text-ink">
                    {gap.name}: {money(Math.abs(gap.gapMinor), gap.currencyCode)}{" "}
                    {gap.gapMinor < 0 ? "more in Horizon than at the bank" : "more at the bank than in Horizon"} since{" "}
                    {formatDayMonth(gap.since.slice(0, 10))}.
                  </p>
                ))}
                <p className="text-[13px] font-medium text-ink-3">
                  The balances here are what the transactions add up to, so one is missing, extra or changed. Ask the assistant to compare with the bank.
                </p>
              </Panel>
            )}
            <Panel className="row-in">
              <PanelLabel>Net worth</PanelLabel>
              <BigNumber>{money(netWorth.netWorthMinor)}</BigNumber>
              <p className="text-base text-ink-2">
                {money(netWorth.assetsMinor)} held · {money(netWorth.liabilitiesMinor)} owed
              </p>
            </Panel>
            {GROUPS.slice(0, 3).map((group) => (
              <AccountGroup key={group.label} label={group.label} accounts={active.filter((a) => inGroup(group, a))} subtitle={subtitle} money={money} />
            ))}
          </div>
          <div className="flex flex-col gap-3 lg:gap-4">
            {GROUPS.slice(3).map((group) => (
              <AccountGroup key={group.label} label={group.label} accounts={active.filter((a) => inGroup(group, a))} subtitle={subtitle} money={money} />
            ))}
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
}: {
  label: string;
  accounts: AccountRow[];
  subtitle: (account: AccountRow) => string;
  money: (minor: number, code?: string) => string;
}) {
  if (accounts.length === 0) return null;
  return (
    <ListCard label={label}>
      {accounts.map((account) => (
        <ListItem key={account.id}>
          <ListItemLink href={`/accounts/${account.id}`}>
            <ListItemContent>
              <ListItemTitle>{account.name}</ListItemTitle>
              <ListItemDescription>{subtitle(account)}</ListItemDescription>
            </ListItemContent>
            <ListItemTrailing>
              <ListItemValue>{money(account.currentBalanceMinor, account.currencyCode)}</ListItemValue>
            </ListItemTrailing>
          </ListItemLink>
        </ListItem>
      ))}
    </ListCard>
  );
}
