import { redirect } from "next/navigation";

/** Recurring income and expenses became bills; what is left here is installments. */
export default function RecurringPage() {
  redirect("/plan/installments");
}
