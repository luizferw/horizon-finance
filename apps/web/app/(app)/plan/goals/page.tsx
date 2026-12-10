import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { listActiveAccounts } from "@/modules/accounts/queries";
import { listGoals } from "@/modules/goals/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { getFutureView } from "@/modules/future/queries";
import { listFinancialReserves } from "@/modules/finance/queries";
import { formatMoney } from "@/lib/format";
import { EmptyState, KeyValue, Panel, PanelLabel, RuleList } from "@/components/horizon/kit";
import { GoalList } from "./goal-list";
import { NewGoalDialog } from "./new-goal-dialog";

export const metadata: Metadata = { title: "Goals" };

export default async function GoalsPage() {
  const user = await requireUser();
  const [goals, accounts, settings, future, reserves] = await Promise.all([
    listGoals(user.id),
    listActiveAccounts(user.id),
    getUserSettings(user.id),
    getFutureView(user.id),
    listFinancialReserves(user.id),
  ]);

  const accountOptions = accounts.map((a) => ({ id: a.id, name: a.name }));
  const newGoal = <NewGoalDialog accounts={accountOptions} defaultCurrency={settings.currencyCode} />;
  const activeReserves = reserves.filter((reserve) => reserve.isActive);

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-4">
      {goals.length === 0 ? (
        <EmptyState title="No goals yet" action={newGoal}>
          An emergency fund, a trip, a down payment — name it, give it a date, and see whether you&apos;re on pace.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          <GoalList
            locale={settings.locale}
            trajectories={Object.fromEntries(future.goals.map((goal) => [goal.id, goal]))}
            goals={goals.map((goal) => ({
              id: goal.id,
              name: goal.name,
              targetAmountMinor: goal.targetAmountMinor,
              currentAmountMinor: goal.currentAmountMinor,
              currencyCode: goal.currencyCode,
              accountId: goal.accountId,
              targetDate: goal.targetDate,
              achievedAt: goal.achievedAt,
              createdAt: goal.createdAt,
              accountName: goal.account?.name ?? null,
            }))}
            accounts={accountOptions}
          />
          <div>{newGoal}</div>
        </div>
      )}

      <Panel className="gap-3">
        <PanelLabel aside="Manage" href="/plan/reserves">
          Reserves
        </PanelLabel>
        {activeReserves.length === 0 ? (
          <p className="text-base text-ink-2">No reserves. A hard reserve is money that safe to spend never counts.</p>
        ) : (
          <RuleList>
            {activeReserves.map((reserve) => (
              <KeyValue
                key={reserve.id}
                label={reserve.name}
                value={formatMoney(reserve.amountMinor, reserve.currencyCode, { locale: settings.locale })}
              />
            ))}
          </RuleList>
        )}
        {activeReserves.some((reserve) => reserve.kind === "hard") && (
          <p className="text-[13px] font-medium text-ink-3">Hard reserves are kept out of safe to spend.</p>
        )}
      </Panel>
    </div>
  );
}
