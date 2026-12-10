import { redirect } from "next/navigation";

/**
 * The Plan overview only repeated what Today, Commitments and Future already
 * show, so its URL lands on Commitments.
 */
export default function PlanPage() {
  redirect("/plan/commitments");
}
