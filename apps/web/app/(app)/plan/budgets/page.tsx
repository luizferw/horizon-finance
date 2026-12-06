import type { Metadata } from "next";
import { todayIso } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { listArchivedBudgets, listBudgetsWithProgress } from "@/modules/budgets/queries";
import { restoreBudget } from "@/modules/budgets/mutations";
import { listCategories } from "@/modules/taxonomy/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { formatMoney, formatMonthName } from "@/lib/format";
import { BigNumber, EmptyState, Panel, PanelLabel } from "@/components/horizon/kit";
import { ArchivedList } from "@/components/shared/archived-list";
import { BudgetList } from "./budget-list";
import { NewBudgetDialog } from "./new-budget-dialog";
import { BRAND_SHORT } from "@/lib/brand";

export const metadata: Metadata = { title: "Budgets" };

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const [budgets, categories, settings, archivedBudgets] = await Promise.all([
    listBudgetsWithProgress(user.id),
    listCategories(user.id),
    getUserSettings(user.id),
    listArchivedBudgets(user.id),
  ]);

  const totalPlanned = budgets.reduce((acc, b) => acc + b.plannedMinor, 0);
  const totalSpent = budgets.reduce((acc, b) => acc + b.spentMinor, 0);
  const currency = budgets[0]?.currencyCode ?? settings.currencyCode;
  const categoryOptions = categories.map((c) => ({
    id: c.id,
    name: c.name,
    color: c.color,
  }));

  const money = (minor: number) => formatMoney(minor, currency, { locale: settings.locale });
  const today = todayIso();
  const newBudget = (
    <NewBudgetDialog
      categories={categoryOptions}
      defaultCurrency={settings.currencyCode}
      defaultOpen={params.new === "1"}
    />
  );

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-start lg:gap-4">
      {budgets.length === 0 ? (
        <div className="lg:col-span-2">
          <EmptyState title="No budgets yet" action={newBudget}>
            A budget is an envelope: pick categories, set a monthly amount, and {BRAND_SHORT} keeps the pace — and reserves what&apos;s left in the forecast.
          </EmptyState>
        </div>
      ) : (
        <>
          <Panel className="gap-3">
            <PanelLabel>
              {formatMonthName(today)} · day {Number(today.slice(8, 10))} of {daysInMonth(today)}
            </PanelLabel>
            <BigNumber>{money(totalSpent)}</BigNumber>
            <p className="text-base text-ink-2">spent of {money(totalPlanned)} budgeted.</p>
            <div className="pt-2">{newBudget}</div>
          </Panel>
          <BudgetList budgets={budgets} categories={categoryOptions} locale={settings.locale} />
        </>
      )}

      <div className="lg:col-span-2">
        <ArchivedList
          rows={archivedBudgets.map((budget) => ({ id: budget.id, name: budget.name }))}
          label="budgets"
          restore={restoreBudget}
        />
      </div>
    </div>
  );
}

/** Calendar days in the month of an ISO date — a label, not a figure. */
function daysInMonth(iso: string): number {
  const [year, month] = iso.split("-").map(Number);
  return new Date(Date.UTC(year!, month!, 0)).getUTCDate();
}
