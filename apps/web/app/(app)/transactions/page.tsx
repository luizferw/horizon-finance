import type { Metadata } from "next";
import { todayIso } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { listActiveAccounts } from "@/modules/accounts/queries";
import { listCategories } from "@/modules/taxonomy/queries";
import { listTags } from "@/modules/tags/queries";
import { getUserSettings } from "@/modules/settings/queries";
import { TransactionsClient } from "./transactions-client";

export const metadata: Metadata = { title: "Activity" };

function param(value: string | string[] | undefined) {
  return typeof value === "string" && value ? value : undefined;
}

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const [accounts, categories, settings, tags] = await Promise.all([
    listActiveAccounts(user.id),
    listCategories(user.id),
    getUserSettings(user.id),
    listTags(user.id),
  ]);

  return (
    <TransactionsClient
      today={todayIso()}
      currency={settings.currencyCode}
      locale={settings.locale}
      accounts={accounts
        .filter((a) => !a.isArchived)
        .map((a) => ({ id: a.id, name: a.name, type: a.type, currencyCode: a.currencyCode }))}
      categories={categories.map((c) => ({ id: c.id, name: c.name, color: c.color }))}
      tags={tags}
      initial={{
        tagId: param(params.tagId),
        status: param(params.status),
        focus: param(params.focus),
        accountId: param(params.accountId),
        type: param(params.type),
        q: param(params.q),
      }}
    />
  );
}
