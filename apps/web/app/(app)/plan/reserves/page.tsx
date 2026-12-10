import { redirect } from "next/navigation";

/** Reserves live with the goals now, on Future › Goals & reserves. */
export default function ReservesPage() {
  redirect("/plan/goals");
}
