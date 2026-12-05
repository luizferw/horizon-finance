import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { listImportFiles } from "@/modules/imports/queries";
import { PageHeader } from "@/components/app-shell/page-header";
import { formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Import CSV" };

export default async function ImportPage() {
  const user = await requireUser();
  // PRD R10: transactions only come from the Open Finance sync, so the import
  // wizard is gone; past imports stay listed as history.
  const files = await listImportFiles(user.id);

  return (
    <>
      <PageHeader
        back={{ href: "/transactions", label: "Activity" }}
        title="Import"
        description="Transactions come only from Open Finance"
      />
      <main className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-6">
        <Card>
          <CardContent className="text-sm text-muted-foreground">
            File imports are disabled: the ledger is fed only by{" "}
            <Link href="/settings/open-finance" className="underline underline-offset-4">
              Open Finance
            </Link>
            . What you expect to pay or receive belongs in bills, recurring rules or purchase
            plans, which are projections until the bank row arrives.
          </CardContent>
        </Card>

        {files.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="micro-label">Recent imports</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-dashed">
                {files.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-amount text-sm">{file.fileName}</p>
                      <p className="text-xs text-muted-foreground">
                        {file.account?.name ?? "No account"} ·{" "}
                        {formatDate(file.createdAt.toISOString().slice(0, 10))} ·{" "}
                        {file.rowCount} rows
                      </p>
                    </div>
                    <Badge
                      variant={file.status === "committed" ? "secondary" : "outline"}
                      className="capitalize"
                    >
                      {file.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </main>
    </>
  );
}
