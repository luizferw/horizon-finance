import { Suspense } from "react";
import { todayIso } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { formatMonthName } from "@/lib/format";
import { listCreditCards } from "@/modules/finance/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { AffordSheet } from "@/components/plan/afford-sheet";
import { PlanHeader } from "./plan-header";

export default async function PlanLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [cards, settings] = await Promise.all([listCreditCards(user.id), getUserSettings(user.id)]);

  return (
    <>
      <PlanHeader
        month={formatMonthName(todayIso())}
        afford={
          <Suspense>
            <AffordSheet
              cards={cards.map((card) => ({ id: card.id, name: card.name }))}
              currency={settings.currencyCode}
              locale={settings.locale}
            />
          </Suspense>
        }
      />
      <div className="flex flex-col px-4 lg:px-0">{children}</div>
    </>
  );
}
