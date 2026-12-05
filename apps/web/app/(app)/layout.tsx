import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { isOnboarded } from "@/modules/onboarding/queries";
import { DesktopSidebar } from "@/components/app-shell/desktop-sidebar";
import { TabBar } from "@/components/app-shell/tab-bar";
import { CommandMenuProvider } from "@/components/command-menu/command-menu";
import { OfflineNotice } from "@/components/app-shell/offline-notice";

export const dynamic = "force-dynamic";

/**
 * One responsive shell. A phone (and the Android app's WebView) gets the
 * floating tab bar; from `lg` up the same screens sit beside a sidebar.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  if (!(await isOnboarded(user.id))) redirect("/onboarding");

  return (
    <CommandMenuProvider>
      <div className="flex min-h-svh w-full bg-black">
        <DesktopSidebar />
        <div className="flex min-w-0 flex-1 flex-col pt-[env(safe-area-inset-top)] pb-tabbar lg:pt-10 lg:pr-10 lg:pb-12 lg:pl-4">
          <div className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col">
            <OfflineNotice />
            {children}
          </div>
        </div>
        <TabBar />
      </div>
    </CommandMenuProvider>
  );
}
