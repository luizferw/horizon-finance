import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { listOpenInstallmentPlans } from "@/modules/finance/queries";
import { EmptyState } from "@/components/horizon/kit";
import { InstallmentList } from "./installment-list";

export const metadata: Metadata = { title: "Installments" };

/**
 * Card purchases still being paid off. Recurring income and expenses are
 * bills now (to pay or to receive), so this screen is only what each card's
 * instalments commit you to.
 */
export default async function InstallmentsPage() {
  const user = await requireUser();
  const plans = await listOpenInstallmentPlans(user.id);

  if (plans.length === 0) {
    return (
      <EmptyState title="No installments">
        Card purchases split into instalments show here while they are being paid off.
      </EmptyState>
    );
  }
  return <InstallmentList plans={plans} />;
}
