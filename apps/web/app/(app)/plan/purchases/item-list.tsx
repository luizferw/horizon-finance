import { formatDate, formatMoney } from "@/lib/format";
import {
  List,
  ListItem,
  ListItemActions,
  ListItemContent,
  ListItemDescription,
  ListItemLeading,
  ListItemNote,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "@/components/horizon/list";
import { PurchaseItemActions } from "./item-actions";
import { PurchaseItemActiveToggle } from "./item-active-toggle";

export interface PurchaseItemView {
  id: string;
  name: string;
  isActive: boolean;
  estimatedPriceMinor: number;
  purchaseDate: string | null;
  accountId: string | null;
  installments: number;
}

type AccountOption = { id: string; name: string; type: string };

/** A plan's items, on the plans list and on the plan's own screen alike. */
export function PurchaseItemList({
  items,
  currencyCode,
  accounts,
}: {
  items: PurchaseItemView[];
  currencyCode: string;
  accounts: AccountOption[];
}) {
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  return (
    <List>
      {items.map((item) => {
        const account = item.accountId ? accountById.get(item.accountId) : undefined;
        return (
          <ListItem key={item.id} muted={!item.isActive}>
            <ListItemLeading>
              <PurchaseItemActiveToggle item={{ id: item.id, name: item.name, isActive: item.isActive }} />
            </ListItemLeading>
            <ListItemContent>
              <ListItemTitle className={item.isActive ? undefined : "line-through"}>{item.name}</ListItemTitle>
              <ListItemDescription>
                {item.purchaseDate ? formatDate(item.purchaseDate) : "No date yet"} · {account?.name ?? "no account yet"}
              </ListItemDescription>
            </ListItemContent>
            <ListItemTrailing>
              <ListItemValue className={item.isActive ? undefined : "line-through"}>
                {formatMoney(item.estimatedPriceMinor, currencyCode)}
              </ListItemValue>
              {item.installments > 1 && <ListItemNote>{item.installments}×</ListItemNote>}
            </ListItemTrailing>
            <ListItemActions>
              <PurchaseItemActions
                item={{
                  id: item.id,
                  name: item.name,
                  estimatedPriceMinor: item.estimatedPriceMinor,
                  purchaseDate: item.purchaseDate,
                  accountId: item.accountId,
                  installments: item.installments,
                }}
                currencyCode={currencyCode}
                accounts={accounts}
              />
            </ListItemActions>
          </ListItem>
        );
      })}
    </List>
  );
}
