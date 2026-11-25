import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { listAccounts } from "@/modules/accounts/queries";
import { listCategories } from "@/modules/taxonomy/queries";
import { PageHeader } from "@/components/app-shell/page-header";
import { TransactionsClient } from "./transactions-client";

export const metadata: Metadata = { title: "Transactions" };

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const [accounts, categories] = await Promise.all([
    listAccounts(user.id),
    listCategories(user.id),
  ]);

  return (
    <>
      <PageHeader title="Transactions" description="The full ledger, synced from Open Finance" />
      {/* No padded <main>: the client renders its own tier-2 strip full-bleed
          (sticky under the header) and pads its body itself. */}
      <TransactionsClient
        accounts={accounts.map((a) => ({
          id: a.id,
          name: a.name,
          currencyCode: a.currencyCode,
        }))}
        categories={categories.map((c) => ({
          id: c.id,
          name: c.name,
          color: c.color,
        }))}
        initialStatus={typeof params.status === "string" ? params.status : undefined}
        initialFocusId={typeof params.focus === "string" ? params.focus : undefined}
      />
    </>
  );
}
