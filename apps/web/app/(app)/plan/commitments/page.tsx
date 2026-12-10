import type { Metadata } from "next";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar03Icon } from "@hugeicons/core-free-icons";
import { requireUser } from "@/lib/session";
import { formatMoney, formatMonth, formatWeekdayDay } from "@/lib/format";
import { getUpcomingCommitments } from "@/modules/finance/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { SectionHeader } from "@/components/horizon/kit";
import {
  ListCard,
  ListItem,
  ListItemContent,
  ListItemDescription,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "@/components/horizon/list";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

export const metadata: Metadata = { title: "Commitments" };

/** How far ahead the agenda looks. */
const HORIZON_DAYS = 180;

export default async function CommitmentsPage() {
  const user = await requireUser();
  const [settings, commitments] = await Promise.all([
    getUserSettings(user.id),
    getUpcomingCommitments(user.id, HORIZON_DAYS),
  ]);
  const currency = settings.currencyCode;

  const sorted = [...commitments].sort((a, b) => a.expectedAt.localeCompare(b.expectedAt));
  const byMonth = new Map<string, typeof sorted>();
  for (const commitment of sorted) {
    const key = commitment.expectedAt.slice(0, 7);
    const group = byMonth.get(key) ?? [];
    group.push(commitment);
    byMonth.set(key, group);
  }

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader
        title="Upcoming commitments"
        description={`Everything the forecast expects to leave your accounts over the next ${HORIZON_DAYS} days — bills, recurring payments and card statements.`}
      />

      {sorted.length === 0 ? (
        <Empty className="border border-dashed py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HugeiconsIcon icon={Calendar03Icon} />
            </EmptyMedia>
            <EmptyTitle>Nothing committed ahead</EmptyTitle>
            <EmptyDescription>
              Bills, recurring payments, and card statements will show up here as they&apos;re expected.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
          {[...byMonth.entries()].map(([month, items]) => (
            <ListCard key={month} label={formatMonth(month)}>
              {items.map((item) => (
                <ListItem key={item.logicalKey}>
                  <ListItemContent>
                    <ListItemTitle>{commitmentLabel(item.label)}</ListItemTitle>
                    <ListItemDescription>
                      {formatWeekdayDay(item.expectedAt)} · {CONFIDENCE_LABEL[item.confidence] ?? item.confidence}
                    </ListItemDescription>
                  </ListItemContent>
                  <ListItemTrailing>
                    <ListItemValue>{formatMoney(Math.abs(item.amountMinor), currency, { locale: settings.locale })}</ListItemValue>
                  </ListItemTrailing>
                </ListItem>
              ))}
            </ListCard>
          ))}
        </div>
      )}
    </div>
  );
}

const CONFIDENCE_LABEL: Record<string, string> = {
  ACTUAL: "Posted",
  CONFIRMED: "Confirmed",
  HIGH: "Expected",
  MEDIUM: "Estimated",
  LOW: "Rough estimate",
};

/** A card statement's engine label is "Fatura <card>"; the app speaks English. */
function commitmentLabel(label: string): string {
  return label.startsWith("Fatura ") ? `${label.slice("Fatura ".length)} statement` : label;
}
