import { formatDate } from "@/lib/format";
import {
  ListCard,
  ListItem,
  ListItemContent,
  ListItemDescription,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "@/components/horizon/list";
import { FlowAmount } from "@/components/horizon/flow-amount";

export interface CardPurchaseRow {
  id: string;
  purchaseDate: string;
  description: string;
  merchant: string | null;
  totalAmountMinor: number;
  totalInstallments: number | null;
}

/**
 * The purchases on a card. Read-only: every one came from the bank through
 * Open Finance (PRD R10), so there is nothing here to take back — a wrong
 * charge is disputed with the bank and disappears on the next sync.
 */
export function CardPurchaseList({
  purchases,
  currencyCode,
  locale,
}: {
  purchases: CardPurchaseRow[];
  currencyCode: string;
  locale: string;
}) {
  return (
    <ListCard label="Purchases">
      {purchases.map((purchase) => (
        <ListItem key={purchase.id}>
          <ListItemContent>
            <ListItemTitle
              badge={
                purchase.totalInstallments && purchase.totalInstallments > 1
                  ? `${purchase.totalInstallments}×`
                  : undefined
              }
            >
              {purchase.description}
            </ListItemTitle>
            <ListItemDescription>
              {formatDate(purchase.purchaseDate)}
              {purchase.merchant && ` · ${purchase.merchant}`}
            </ListItemDescription>
          </ListItemContent>
          <ListItemTrailing>
            <ListItemValue>
              <FlowAmount signedMinor={-purchase.totalAmountMinor} currencyCode={currencyCode} locale={locale} />
            </ListItemValue>
          </ListItemTrailing>
        </ListItem>
      ))}
    </ListCard>
  );
}
