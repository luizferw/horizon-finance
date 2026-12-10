import type { Metadata } from "next";
import { todayIso } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { listBillAutoPayTexts, listBills } from "@/modules/bills/queries";
import { listActiveAccounts } from "@/modules/accounts/queries";
import { listCategories } from "@/modules/taxonomy/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { BigNumber, EmptyState, Panel, PanelLabel } from "@/components/horizon/kit";
import { moneyIn } from "@/components/plan/sections";
import { getFutureView } from "@/modules/future/queries";
import { formatWeekdayDay } from "@/lib/format";
import { orderBills } from "@/modules/commitments/queries";
import { BillList } from "./bill-list";
import { NewBillDialog } from "./new-bill-dialog";
import { BRAND_SHORT } from "@/lib/brand";

export const metadata: Metadata = { title: "Bills" };

export default async function BillsPage() {
  const user = await requireUser();
  const [bills, accounts, categories, settings, future, autoPay] = await Promise.all([
    listBills(user.id),
    listActiveAccounts(user.id),
    listCategories(user.id),
    getUserSettings(user.id),
    getFutureView(user.id),
    listBillAutoPayTexts(user.id),
  ]);

  const money = moneyIn(settings.locale);
  const accountOptions = accounts.map((a) => ({ id: a.id, name: a.name }));
  const categoryOptions = categories.map((c) => ({ id: c.id, name: c.name, color: c.color }));
  const overdue = bills.filter((b) => b.state === "overdue");
  const nextDue = orderBills(bills).find((b) => b.state === "due_soon" || b.state === "upcoming");
  const newBill = (
    <NewBillDialog accounts={accountOptions} categories={categoryOptions} defaultCurrency={settings.currencyCode} />
  );

  if (bills.length === 0) {
    return (
      <EmptyState title="No bills yet" action={newBill}>
        Rent, utilities, subscriptions — add what you expect to pay and when, and {BRAND_SHORT} counts it in the forecast before it&apos;s due.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-start lg:gap-4">
      <Panel className="gap-3">
        <PanelLabel>To pay per month</PanelLabel>
        <BigNumber>{money(future.billsMonthlyMinor, settings.currencyCode)}</BigNumber>
        {future.billsIncomeMonthlyMinor > 0 && (
          <p className="text-[13px] font-medium text-ink-3">
            {money(future.billsIncomeMonthlyMinor, settings.currencyCode)} to receive per month
          </p>
        )}
        <p className="text-base text-ink-2">
          {overdue.length > 0
            ? `${overdue.length} late. `
            : "Nothing late. "}
          {nextDue
            ? `Next: ${nextDue.bill.name}, due ${formatWeekdayDay(nextDue.bill.nextDueDate)}.`
            : "Nothing else due soon."}
        </p>
        <div className="pt-2">{newBill}</div>
      </Panel>
      <BillList
        today={todayIso()}
        locale={settings.locale}
        bills={orderBills(bills).map(({ bill, state, daysUntilDue }) => ({
          id: bill.id,
          name: bill.name,
          direction: bill.direction === "receivable" ? "receivable" : "payable",
          expectedAmountMinor: bill.expectedAmountMinor,
          currencyCode: bill.currencyCode,
          recurrence: bill.recurrence,
          nextDueDate: bill.nextDueDate,
          lastPaidDate: bill.lastPaidDate,
          isActive: bill.isActive,
          amountStrategy: bill.amountStrategy,
          remainingPayments: bill.remainingPayments,
          accountId: bill.accountId,
          accountName: bill.account?.name ?? null,
          categoryId: bill.categoryId,
          category: bill.category,
          autoPayText: autoPay.get(bill.id) ?? null,
          notes: bill.notes,
          state,
          daysUntilDue,
        }))}
        accounts={accountOptions}
        categories={categoryOptions}
      />
    </div>
  );
}
