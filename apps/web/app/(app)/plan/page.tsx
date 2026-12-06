import type { Metadata } from "next";
import Link from "next/link";
import { todayIso } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { listBills } from "@/modules/bills/queries";
import { listBudgetsWithProgress } from "@/modules/budgets/queries";
import { getFutureView } from "@/modules/future/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { Panel, PanelLabel, RuleList } from "@/components/horizon/kit";
import { BillRow, BudgetRow, CardRow, GoalRow, moneyIn } from "@/components/plan/sections";
import { loadCardViews, orderBills } from "./plan-data";

export const metadata: Metadata = { title: "Plan" };

/**
 * Plan at a glance (frame D3): cards, bills, budgets and goals together, two
 * columns on desktop and stacked on a phone, each linking to its own screen.
 */
export default async function PlanPage() {
  const user = await requireUser();
  const today = todayIso();
  const [settings, cards, bills, budgets, future] = await Promise.all([
    getUserSettings(user.id),
    loadCardViews(user.id),
    listBills(user.id),
    listBudgetsWithProgress(user.id),
    getFutureView(user.id),
  ]);
  const money = moneyIn(settings.locale);
  const dueBills = orderBills(bills.filter((b) => b.state === "overdue" || b.state === "due_soon" || b.state === "upcoming")).slice(0, 4);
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
          <PanelLabel aside={overdue > 0 ? `${overdue} late` : "All bills"} href="/plan/bills">
            Bills
          </PanelLabel>
          {dueBills.length === 0 ? (
            <EmptyLine href="/plan/bills">Nothing due. Add rent, utilities and subscriptions to see them coming.</EmptyLine>
          ) : (
            <RuleList>
              {dueBills.map((view) => (
                <Link key={view.bill.id} href="/plan/bills" className="rounded-[12px] outline-none focus-visible:outline-2 focus-visible:outline-ink">
                  <BillRow view={view} today={today} money={money} />
                </Link>
              ))}
            </RuleList>
          )}
        </Panel>
      </div>

      <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
        <Panel className="gap-4">
          <PanelLabel aside="All budgets" href="/plan/budgets">
            Budgets
          </PanelLabel>
          {budgetsByPressure.length === 0 ? (
            <EmptyLine href="/plan/budgets">Set a monthly amount for a few categories to see their pace.</EmptyLine>
          ) : (
            budgetsByPressure.map((budget) => <BudgetRow key={budget.id} budget={budget} money={money} compact />)
          )}
        </Panel>

        <Panel className="gap-4">
          <PanelLabel aside={`${future.goals.length} ${future.goals.length === 1 ? "goal" : "goals"}`} href="/plan/goals">
            Goals
          </PanelLabel>
          {future.goals.length === 0 ? (
            <EmptyLine href="/plan/goals">Name something you&apos;re saving toward.</EmptyLine>
          ) : (
            future.goals.map((goal) => <GoalRow key={goal.id} goal={goal} money={money} compact />)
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
