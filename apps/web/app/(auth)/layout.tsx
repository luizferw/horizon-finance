import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

/**
 * Sign-in and its code step (frames 01 and 15): one narrow column on black,
 * the same on a phone and centred on a desktop.
 */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (session) redirect("/overview");

  return (
    <main className="flex min-h-svh flex-col bg-black px-6 pt-[calc(env(safe-area-inset-top)+72px)] pb-[calc(env(safe-area-inset-bottom)+32px)] sm:items-center sm:justify-center sm:pt-12">
      <div className="flex w-full max-w-[400px] flex-1 flex-col sm:flex-none">{children}</div>
    </main>
  );
}
