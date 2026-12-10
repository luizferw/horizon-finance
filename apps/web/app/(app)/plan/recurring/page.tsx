import type { Metadata } from "next";
import { HugeiconsIcon } from "@hugeicons/react";
import { RepeatIcon } from "@hugeicons/core-free-icons";
import { requireUser } from "@/lib/session";
import { listActiveAccounts } from "@/modules/accounts/queries";
import { listRecurring } from "@/modules/recurring/queries";
import { listOpenInstallmentPlans } from "@/modules/finance/queries";
import { listCategories } from "@/modules/taxonomy/queries";
import { getUserSettings } from "@/modules/settings/queries";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { SectionHeader } from "@/components/horizon/kit";
import { NewRecurringDialog } from "./new-recurring-dialog";
import { InstallmentList } from "./installment-list";
import { RecurringList } from "./recurring-list";

export const metadata: Metadata = { title: "Recurring" };

export default async function RecurringPage() {
  const user = await requireUser();
  const [items, accounts, categories, settings, installmentPlans] = await Promise.all([
    listRecurring(user.id),
    listActiveAccounts(user.id),
    listCategories(user.id),
    getUserSettings(user.id),
    listOpenInstallmentPlans(user.id),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader
        title="Recurring money"
        description="Scheduled income, expenses, and transfers project into the forecast and are matched to what the bank reports."
        action={
          <NewRecurringDialog
            accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
            categories={categories.map((c) => ({
              id: c.id,
              name: c.name,
              color: c.color,
            }))}
            defaultCurrency={settings.currencyCode}
          />
        }
      />

      {items.length === 0 ? (
        <Empty className="border border-dashed py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HugeiconsIcon icon={RepeatIcon} />
            </EmptyMedia>
            <EmptyTitle>No recurring transactions</EmptyTitle>
            <EmptyDescription>
              Add salary, subscriptions, SIPs, or transfers that happen on a
              schedule. They are projected, then matched to the bank&apos;s rows.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <RecurringList
          items={items.map((item) => ({
            id: item.id,
            name: item.name,
            type: item.type,
            accountId: item.accountId,
            transferAccountId: item.transferAccountId,
            categoryId: item.categoryId,
            amountMinor: item.amountMinor,
            currencyCode: item.currencyCode,
            description: item.description,
            interval: item.interval,
            nextRunDate: item.nextRunDate,
            lastRunDate: item.lastRunDate,
            isActive: item.isActive,
            accountName: item.account.name,
            category: item.category,
          }))}
          accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
          categories={categories.map((c) => ({
            id: c.id,
            name: c.name,
            color: c.color,
          }))}
        />
      )}

      <div className="pt-4">
        <InstallmentList plans={installmentPlans} />
      </div>
    </div>
  );
}
