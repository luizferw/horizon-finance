import type { Metadata } from "next";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { ShoppingBag01Icon } from "@hugeicons/core-free-icons";
import { requireUser } from "@/lib/session";
import { formatDate } from "@/lib/format";
import { listActiveAccounts } from "@/modules/accounts/queries";
import { listPurchasePlans } from "@/modules/finance/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { Panel, SectionHeader } from "@/components/horizon/kit";
import { Pill } from "@/components/horizon/list";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PurchaseItemList } from "./item-list";
import { NewPurchasePlanDialog } from "./new-plan-dialog";
import { PurchasePlanActions } from "./plan-actions";
import { PlanTotalsLine } from "./plan-totals";

export const metadata: Metadata = { title: "Purchases" };

const PLAN_STATUS_LABEL: Record<string, string> = {
  active: "Active",
  completed: "Completed",
  archived: "Archived",
};

export default async function PurchasesPage() {
  const user = await requireUser();
  const [plans, settings, accounts] = await Promise.all([
    listPurchasePlans(user.id),
    getUserSettings(user.id),
    listActiveAccounts(user.id),
  ]);
  const accountOptions = accounts.map((account) => ({
    id: account.id,
    name: account.name,
    type: account.type,
  }));

  // Archived plans are kept for history; no screen lists them.
  const visible = plans.filter((plan) => plan.status !== "archived");

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader
        title="Purchase plans"
        description="What you're planning to buy, and how it would fit against your money."
        action={<NewPurchasePlanDialog defaultCurrency={settings.currencyCode} />}
      />

      {visible.length === 0 ? (
        <Empty className="border border-dashed py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HugeiconsIcon icon={ShoppingBag01Icon} />
            </EmptyMedia>
            <EmptyTitle>Nothing planned yet</EmptyTitle>
            <EmptyDescription>
              Group the things you&apos;re considering buying into a plan to compare how each would land on your cash.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col gap-3 lg:gap-4">
          {visible.map((plan) => (
            <Panel key={plan.id} as="article">
              <div className="flex min-w-0 items-start gap-3">
                <Link
                  href={`/plan/purchases/${plan.id}`}
                  className="-m-1 flex min-w-0 flex-1 flex-col gap-0.5 rounded-[14px] p-1 outline-none focus-visible:outline-2 focus-visible:outline-ink"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-base font-semibold text-ink">{plan.name}</span>
                    {plan.status !== "active" && <Pill>{PLAN_STATUS_LABEL[plan.status] ?? plan.status}</Pill>}
                  </span>
                  <span className="truncate text-[13px] font-medium text-ink-3">
                    {plan.targetDate ? `Target ${formatDate(plan.targetDate)}` : "No target date"}
                    {plan.description ? ` · ${plan.description}` : ""}
                  </span>
                  <PlanTotalsLine
                    totals={{
                      estimatedTotalMinor: plan.estimatedTotalMinor,
                      remainingEstimateMinor: plan.remainingEstimateMinor,
                      purchasedTotalMinor: plan.purchasedTotalMinor,
                      overBudgetMinor: plan.overBudgetMinor,
                      underBudgetMinor: plan.underBudgetMinor,
                      budgetMinor: plan.budgetMinor,
                      currencyCode: plan.currencyCode,
                    }}
                  />
                </Link>
                <span className="-mr-2 shrink-0">
                  <PurchasePlanActions
                    plan={{
                      id: plan.id,
                      name: plan.name,
                      description: plan.description,
                      targetDate: plan.targetDate,
                      budgetMinor: plan.budgetMinor,
                      currencyCode: plan.currencyCode,
                      status: plan.status,
                    }}
                  />
                </span>
              </div>

              {plan.items.length === 0 ? (
                <p className="text-[13px] font-medium text-ink-3">No items in this plan yet.</p>
              ) : (
                <PurchaseItemList items={plan.items} currencyCode={plan.currencyCode} accounts={accountOptions} />
              )}
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
