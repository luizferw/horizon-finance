import type { Metadata } from "next";
import Link from "next/link";
import { todayIso } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { listBills } from "@/modules/bills/queries";
import { listBudgetsWithProgress } from "@/modules/budgets/queries";
import { getFutureView } from "@/modules/future/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { Panel, PanelLabel, RuleList } from "@/components/horizon/kit";
import { BudgetRow, CardRow, GoalRow, moneyIn } from "@/components/plan/sections";
import { DueList } from "@/components/plan/due-list";
import { List, ListItem } from "@/components/horizon/list";
import { buildUserForecastDetailed } from "@/modules/finance/queries";
import { daysToMonthEnd, dueThisMonth, loadCardViews } from "./plan-data";

export const metadata: Metadata = { title: "Plan" };

/**
 * Plan at a glance (frame D3): cards, bills, budgets and goals together, two
 * columns on desktop and stacked on a phone, each linking to its own screen.
 */
export default async function PlanPage() {
  const user = await requireUser();
  const today = todayIso();
  const [settings, cards, bills, budgets, future, detailed] = await Promise.all([
    getUserSettings(user.id),
    loadCardViews(user.id),
    listBills(user.id),
    listBudgetsWithProgress(user.id),
    getFutureView(user.id),
    buildUserForecastDetailed(user.id, daysToMonthEnd(today)),
  ]);
  const money = moneyIn(settings.locale);
  // Every bill and card statement still due this month, as Today lists them.
  const due = dueThisMonth({
    bills,
    forecast: detailed.forecast,
    labels: detailed.labels,
    today,
    currencyCode: settings.currencyCode,
  });
  const budgetsByPressure = [...budgets].sort((a, b) => b.ratio - a.ratio).slice(0, 4);
  const overdue = bills.filter((b) => b.state === "overdue").length;

  return (
    <div className="grid gap-3 lg:grid-cols-2 lg:items-start lg:gap-4">
      <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
        <Panel>
          <PanelLabel aside="All cards" href="/plan/cards">
            Cards
          </PanelLabel>
          {cards.length === 0 ? (
            <EmptyLine href="/plan/cards">Add a card&apos;s limit and closing day to see its statements here.</EmptyLine>
          ) : (
            <RuleList>
              {cards.map((card) => (
                <CardRow key={card.id} card={card} money={money} />
              ))}
            </RuleList>
          )}
        </Panel>

        <Panel>
          <PanelLabel aside={overdue > 0 ? `${overdue} late` : "Commitments"} href="/plan/commitments">
            Due this month
          </PanelLabel>
          {due.length === 0 ? (
            <EmptyLine href="/plan/commitments">Nothing else due this month.</EmptyLine>
          ) : (
            <DueList rows={due} today={today} locale={settings.locale} />
          )}
        </Panel>
      </div>

      <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
        <Panel>
          <PanelLabel aside="All budgets" href="/plan/budgets">
            Budgets
          </PanelLabel>
          {budgetsByPressure.length === 0 ? (
            <EmptyLine href="/plan/budgets">Set a monthly amount for a few categories to see their pace.</EmptyLine>
          ) : (
            <List>
              {budgetsByPressure.map((budget) => (
                <ListItem key={budget.id}>
                  <BudgetRow budget={budget} money={money} />
                </ListItem>
              ))}
            </List>
          )}
        </Panel>

        <Panel>
          <PanelLabel aside={`${future.goals.length} ${future.goals.length === 1 ? "goal" : "goals"}`} href="/plan/goals">
            Goals
          </PanelLabel>
          {future.goals.length === 0 ? (
            <EmptyLine href="/plan/goals">Name something you&apos;re saving toward.</EmptyLine>
          ) : (
            <List>
              {future.goals.map((goal) => (
                <ListItem key={goal.id}>
                  <GoalRow goal={goal} money={money} />
                </ListItem>
              ))}
            </List>
          )}
        </Panel>
      </div>
    </div>
  );
}

function EmptyLine({ children, href }: { children: React.ReactNode; href: string }) {
  return (
    <Link href={href} className="rounded-sm text-base text-ink-2 hover:text-ink">
      {children}
    </Link>
  );
}
