import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { SESSION_DAYS } from "@/lib/auth-policy";
import { Panel, ScreenBody, ScreenHeader } from "@/components/horizon/kit";
import { TwoFactorSettings } from "@/components/settings/two-factor-settings";

export const metadata: Metadata = { title: "Security" };

export default async function SecurityPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <>
      <ScreenHeader title="Security" back={{ href: "/settings", label: "Settings" }} />
      <ScreenBody className="max-w-2xl">
        <Panel className="gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-heading text-ink">Two-factor authentication</h2>
            <p className="text-base text-ink-2">
              A code from an authenticator app, asked after your password. A device you mark as
              trusted skips it for {SESSION_DAYS} days.
            </p>
          </div>
          <TwoFactorSettings enabled={session.user.twoFactorEnabled === true} />
        </Panel>
      </ScreenBody>
    </>
  );
}
