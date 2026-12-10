import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { listActiveAccounts } from "@/modules/accounts/queries";
import { listGoals } from "@/modules/goals/queries";
import { loadSavingsPlans, type GoalSavingsPlan } from "@/modules/goals/savings";
import { addDays, todayIso } from "@horizon/domain";
import { getUserSettings } from "@/modules/settings/queries";
import { getFutureView } from "@/modules/future/queries";
import { listFinancialReserves } from "@/modules/finance/queries";
import { EmptyState, Panel, PanelLabel } from "@/components/horizon/kit";
import { GoalList } from "./goal-list";
import { NewGoalDialog } from "./new-goal-dialog";
import { NewReserveDialog } from "../reserves/new-reserve-dialog";
import { ReserveList } from "../reserves/reserve-list";

export const metadata: Metadata = { title: "Goals & reserves" };

const BLOCKER_TEXT: Record<NonNullable<GoalSavingsPlan["blocker"]>, string> = {
  no_account: "pick the account it goes to",
  account_not_savings: "its account is not a savings account, so nothing is held aside",
  account_archived: "its account is archived",
  other_currency: "not in your default currency, so not in the forecast",
};

/** This cycle of a goal's monthly saving: the latest occurrence on or before today, else the next one. */
function savingView(plan: GoalSavingsPlan | undefined, today: string) {
  if (!plan) return null;
  const past = plan.occurrences.filter((o) => o.occurrenceDate <= today);
  const cycle = past.at(-1) ?? plan.occurrences.find((o) => o.occurrenceDate > today) ?? null;
  return {
    blocker: plan.blocker ? BLOCKER_TEXT[plan.blocker] : null,
    cycle: cycle && {
      occurrenceDate: cycle.occurrenceDate,
      expectedMinor: cycle.expectedMinor,
      savedMinor: cycle.savedMinor,
      remainingMinor: cycle.remainingMinor,
      status: cycle.status,
    },
  };
}

export default async function GoalsPage() {
  const user = await requireUser();
  const today = todayIso();
  const [goals, accounts, settings, future, reserves] = await Promise.all([
    listGoals(user.id),
    listActiveAccounts(user.id),
    getUserSettings(user.id),
    getFutureView(user.id),
    listFinancialReserves(user.id),
  ]);
  const savingsPlans = new Map(
    (await loadSavingsPlans(user.id, today, addDays(today, 45), settings.currencyCode)).map((plan) => [plan.goalId, plan]),
  );

  const accountOptions = accounts.map((a) => ({ id: a.id, name: a.name }));
  const newGoal = <NewGoalDialog accounts={accountOptions} defaultCurrency={settings.currencyCode} />;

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
              monthlyContributionMinor: goal.monthlyContributionMinor,
              contributionDay: goal.contributionDay,
              saving: savingView(savingsPlans.get(goal.id), today),
            }))}
            accounts={accountOptions}
          />
          <div>{newGoal}</div>
        </div>
      )}

      {/* Reserves are money set aside like a goal's, but protected: a hard one
          is a floor safe to spend never crosses. They live here, with the goals. */}
      <Panel className="gap-3">
        <PanelLabel>Reserves</PanelLabel>
        {reserves.length === 0 ? (
          <p className="text-base text-ink-2">No reserves. A hard reserve is money that safe to spend never counts.</p>
        ) : (
          <ReserveList
            reserves={reserves.map((reserve) => ({
              id: reserve.id,
              name: reserve.name,
              kind: reserve.kind,
              amountMinor: reserve.amountMinor,
              currencyCode: reserve.currencyCode,
              isActive: reserve.isActive,
            }))}
          />
        )}
        <p className="text-[13px] font-medium text-ink-3">
          Hard reserves are kept out of safe to spend; soft ones only warn when a simulated purchase would eat into them.
        </p>
        <div>
          <NewReserveDialog defaultCurrency={settings.currencyCode} />
        </div>
      </Panel>
    </div>
  );
}
