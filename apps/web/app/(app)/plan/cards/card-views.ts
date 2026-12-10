import "server-only";
import { getCardStatement, listCreditCards } from "@/modules/finance/queries";

/** A card as the Cards screen shows it: its limit, what it carries and its open and last statements. */
export interface CardView {
  id: string;
  name: string;
  currencyCode: string;
  creditLimitMinor: number;
  committedMinor: number;
  /** 0–100, as `listCreditCards` reports it. */
  utilizationPercent: number;
  scheduledInstallmentsMinor: number;
  open: { totalMinor: number; closesAt: string; dueAt: string } | null;
  lastClosed: { totalMinor: number; dueAt: string; status: string } | null;
}

export async function loadCardViews(userId: string): Promise<CardView[]> {
  const cards = await listCreditCards(userId);
  const statements = await Promise.all(cards.map((card) => getCardStatement(userId, card.id)));
  return cards.map((card, i) => {
    const cycles = statements[i]?.cycles ?? [];
    // The statement open now is the open one that closes first; later months
    // already carry instalments but aren't being spent in yet.
    const open =
      cycles
        .filter((cycle) => cycle.status === "open")
        .sort((a, b) => a.closesAt.localeCompare(b.closesAt))[0] ?? null;
    const lastClosed = cycles.find((cycle) => cycle.status !== "open") ?? null;
    return {
      id: card.id,
      name: card.name,
      currencyCode: card.currencyCode,
      creditLimitMinor: card.creditLimitMinor,
      committedMinor: card.committedMinor,
      utilizationPercent: card.utilizationPercent,
      scheduledInstallmentsMinor: card.scheduledInstallmentsMinor,
      open: open ? { totalMinor: open.totalMinor, closesAt: open.closesAt, dueAt: open.dueAt } : null,
      lastClosed: lastClosed
        ? { totalMinor: lastClosed.totalMinor, dueAt: lastClosed.dueAt, status: lastClosed.status }
        : null,
    };
  });
}
