import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { todayIso } from "@kosh/domain";
import { getSession } from "@/lib/session";
import { SESSION_DAYS } from "@/lib/auth-policy";
import { formatDayMonth } from "@/lib/format";
import { getUserSettings } from "@/modules/settings/queries";
import { getSystemHealth } from "@/modules/system/queries";
import { isOpenFinanceEnabled, listConnections } from "@/modules/open-finance/queries";
import { MORE_NAV } from "@/components/app-shell/nav";
import { KeyValue, Panel, PanelLabel, RuleList, ScreenBody, ScreenHeader } from "@/components/horizon/kit";
import { SignOutButton, SyncBanksButton } from "@/components/settings/settings-actions";
import { SettingsForm } from "./settings-form";
import packageJson from "../../../package.json";

export const metadata: Metadata = { title: "Settings" };

const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });

function lastSyncLabel(at: Date, today: string): string {
  const iso = at.toLocaleDateString("en-CA");
  return `${iso === today ? "Today" : formatDayMonth(iso)}, ${timeFormat.format(at)}`;
}

function LinkRow({ href, label, value }: { href: string; label: string; value?: string }) {
  return (
    <Link
      href={href}
      className="-mx-2 flex min-h-12 items-center rounded-[14px] px-2 outline-none hover:bg-raised/50 focus-visible:outline-2 focus-visible:outline-ink"
    >
      <KeyValue className="w-full" label={label} value={value ?? <span aria-hidden className="text-ink-3">›</span>} />
    </Link>
  );
}

/** Settings (frame 14): the account, the banks, preferences, every other screen, and sign out. */
export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const userId = session.user.id;
  const [settings, health, connections] = await Promise.all([
    getUserSettings(userId),
    getSystemHealth(),
    listConnections(userId),
  ]);
  const today = todayIso();
  const issues = health.checks.filter((check) => check.status !== "ok").length;
  const active = connections.filter((c) => c.isActive);
  const lastSync = active
    .map((c) => c.lastSyncedAt)
    .filter((d): d is Date => !!d)
    .sort((a, b) => b.getTime() - a.getTime())[0];

  return (
    <>
      <ScreenHeader title="Settings" back={{ href: "/overview", label: "Today", mobileOnly: true }} />
      <ScreenBody className="lg:grid lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-3 lg:gap-4">
          <Panel>
            <PanelLabel>Account</PanelLabel>
            <RuleList>
              <KeyValue label="Signed in as" value={session.user.name} />
              <LinkRow
                href="/settings/security"
                label="Two-factor"
                value={session.user.twoFactorEnabled ? "On" : "Off"}
              />
              <KeyValue label="Trusted devices" value={`${SESSION_DAYS} days`} />
            </RuleList>
          </Panel>

          <Panel>
            <PanelLabel aside="Manage" href="/settings/open-finance">
              Banks
            </PanelLabel>
            {!isOpenFinanceEnabled() ? (
              <p className="text-base text-ink-2">Open Finance is off on this server.</p>
            ) : (
              <RuleList>
                <KeyValue label="Last sync" value={lastSync ? lastSyncLabel(lastSync, today) : "Never"} />
                <KeyValue
                  label="Connections"
                  value={active.length ? active.map((c) => c.connectorName ?? c.label ?? "Bank").join(", ") : "None"}
                />
              </RuleList>
            )}
          </Panel>
          {isOpenFinanceEnabled() && active.length > 0 && <SyncBanksButton connectionIds={active.map((c) => c.id)} />}

          <Panel>
            <PanelLabel>Preferences</PanelLabel>
            <SettingsForm settings={settings} />
          </Panel>
        </div>

        <div className="flex flex-col gap-3 lg:gap-4">
          <Panel className="lg:hidden">
            <PanelLabel>More</PanelLabel>
            <RuleList>
              {MORE_NAV.map((item) => (
                <LinkRow key={item.href} href={item.href} label={item.title} />
              ))}
            </RuleList>
          </Panel>

          <Panel>
            <PanelLabel>This server</PanelLabel>
            <RuleList>
              <LinkRow href="/settings/health" label="Health" value={issues === 0 ? "All good" : `${issues} ${issues === 1 ? "issue" : "issues"}`} />
              <LinkRow href="/settings/ai" label="AI and MCP access" />
              <LinkRow href="/settings/open-finance" label="Open Finance" />
              <a
                href="/api/export/transactions"
                download
                className="-mx-2 flex min-h-12 items-center rounded-[14px] px-2 outline-none hover:bg-raised/50 focus-visible:outline-2 focus-visible:outline-ink"
              >
                <KeyValue className="w-full" label="Export activity" value="CSV" />
              </a>
              <KeyValue label="Version" value={packageJson.version} />
            </RuleList>
          </Panel>

          <Panel className="gap-1">
            <SignOutButton />
            <p className="text-[13px] font-medium text-ink-3">
              Ends the session on this device. Next time asks for password and code.
            </p>
          </Panel>
        </div>
      </ScreenBody>
    </>
  );
}
