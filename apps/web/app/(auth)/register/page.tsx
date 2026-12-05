import { redirect } from "next/navigation";

/**
 * Sign-up is closed: Horizon has one owner. Old links land on the sign-in page;
 * a fresh instance gets its user from `pnpm user:create`.
 */
export default function RegisterPage() {
  redirect("/login");
}
