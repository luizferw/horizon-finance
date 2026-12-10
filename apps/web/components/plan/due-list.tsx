import { daysBetween } from "@horizon/domain";
import { formatDayMonth, formatWeekdayDay } from "@/lib/format";
import {
  List,
  ListItem,
  ListItemContent,
  ListItemDescription,
  ListItemLeading,
  ListItemLink,
  ListItemNote,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "@/components/horizon/list";
import { CategoryAvatar } from "@/components/horizon/kit";
import { FlowAmount } from "@/components/horizon/flow-amount";
import type { DueRow } from "@/app/(app)/plan/plan-data";

const KIND_LABEL: Record<DueRow["kind"], string | undefined> = {
  bill: undefined,
  statement: "Card statement",
  recurring: "Recurring",
  other: undefined,
};

/**
 * What is still to pay or receive, as `dueThisMonth` decided it — the same
 * rows on Today, Plan and Forecast. Each goes to where it is managed.
 */
export function DueList({
  rows,
  today,
  locale,
}: {
  rows: DueRow[];
  today: string;
  locale: string;
}) {
  return (
    <List>
      {rows.map((row) => {
        const late = row.overdue ? daysBetween(row.dueDate, today) : 0;
        return (
          <ListItem key={row.key}>
            <ListItemLink href={row.href}>
              <ListItemLeading>
                <CategoryAvatar color={row.category?.color} seed={row.category?.name} />
              </ListItemLeading>
              <ListItemContent>
                <ListItemTitle>{row.title}</ListItemTitle>
                <ListItemDescription className={row.overdue ? "text-ink" : undefined}>
                  {row.overdue
                    ? `${late} ${late === 1 ? "day" : "days"} late · ${formatDayMonth(row.dueDate)}`
                    : row.dueDate === today
                      ? row.incoming
                        ? "Expected today"
                        : "Due today"
                      : `${row.incoming ? "Expected" : "Due"} ${formatWeekdayDay(row.dueDate)}`}
                </ListItemDescription>
              </ListItemContent>
              <ListItemTrailing>
                <ListItemValue>
                  <FlowAmount
                    signedMinor={row.incoming ? row.amountMinor : -row.amountMinor}
                    currencyCode={row.currencyCode}
                    locale={locale}
                  />
                </ListItemValue>
                {KIND_LABEL[row.kind] && <ListItemNote>{KIND_LABEL[row.kind]}</ListItemNote>}
              </ListItemTrailing>
            </ListItemLink>
          </ListItem>
        );
      })}
    </List>
  );
}
