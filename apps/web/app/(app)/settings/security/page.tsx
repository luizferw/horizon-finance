import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { SESSION_DAYS } from "@/lib/auth-policy";
import { PageHeader } from "@/components/app-shell/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TwoFactorSettings } from "@/components/settings/two-factor-settings";

export const metadata: Metadata = { title: "Security" };

export default async function SecurityPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <>
      <PageHeader title="Security" description="Sign-in protection for this account" />
      <main className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
        <Card>
          <CardHeader>
            <CardTitle>Two-factor authentication</CardTitle>
            <CardDescription>
              A code from an authenticator app, asked after your password. A device
              you mark as trusted skips it for {SESSION_DAYS} days.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TwoFactorSettings enabled={session.user.twoFactorEnabled === true} />
          </CardContent>
        </Card>
      </main>
    </>
  );
}
