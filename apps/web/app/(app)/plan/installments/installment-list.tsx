import { formatDate, formatMoney } from "@/lib/format";
import {
  ListCard,
  ListItem,
  ListItemContent,
  ListItemDescription,
  ListItemLink,
  ListItemNote,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "@/components/horizon/list";
import { FlowAmount } from "@/components/horizon/flow-amount";

export interface InstallmentPlanRow {
  id: string;
  cardId: string;
  cardName: string;
  currencyCode: string;
  description: string;
  merchant: string | null;
  totalInstallments: number;
  paidInstallments: number;
  remainingCount: number;
  nextAmountMinor: number;
  nextExpectedAt: string | null;
  lastExpectedAt: string | null;
  remainingTotalMinor: number;
}

/**
 * Installments read like recurring transactions — a fixed amount every month
 * until a known end — so they are listed here rather than buried inside a card.
 *
 * Read-only on purpose. An installment is not a recurrence rule: it belongs to
 * the purchase that created it, the forecast already carries it through that
 * card's statement, and editing it here would be a second, conflicting source
 * of truth. Each row goes to the card it is billed on.
 */
export function InstallmentList({ plans }: { plans: InstallmentPlanRow[] }) {
  if (plans.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <p className="max-w-prose text-[15px] leading-snug text-ink-2">
        Card purchases still being paid off. Already counted in your forecast through each card&apos;s statement.
      </p>
      <ListCard>
        {plans.map((plan) => (
          <ListItem key={plan.id}>
            <ListItemLink href={`/plan/cards/${plan.cardId}`}>
              <ListItemContent>
                <ListItemTitle badge={`${plan.paidInstallments + 1}/${plan.totalInstallments}`}>
                  {plan.description}
                </ListItemTitle>
                <ListItemDescription>
                  {plan.nextExpectedAt ? `Next ${formatDate(plan.nextExpectedAt)}` : "No parcel ahead"}
                  {plan.lastExpectedAt && ` · last ${formatDate(plan.lastExpectedAt)}`}
                </ListItemDescription>
                <ListItemDescription>
                  {plan.cardName} · {formatMoney(plan.remainingTotalMinor, plan.currencyCode)} left
                </ListItemDescription>
              </ListItemContent>
              <ListItemTrailing>
                <ListItemValue>
                  <FlowAmount signedMinor={-plan.nextAmountMinor} currencyCode={plan.currencyCode} />
                </ListItemValue>
                <ListItemNote>per month</ListItemNote>
              </ListItemTrailing>
            </ListItemLink>
          </ListItem>
        ))}
      </ListCard>
    </section>
  );
}
