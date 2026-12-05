import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

/**
 * A personal instance has no audience for a landing page: `/` opens the app,
 * or the sign-in screen without a session. The upstream landing component lives
 * on, unrouted, in components/landing/landing-page.tsx.
 */
export default async function Home() {
  const session = await getSession();
  redirect(session ? "/overview" : "/login");
}
