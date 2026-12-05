import { redirect } from "next/navigation";

/**
 * The review inbox is gone. Since PRD R10 every transaction comes from the Open
 * Finance sync and is final when it lands, so there is nothing left to approve.
 * Old bookmarks land on the ledger instead of a 404.
 */
export default function InboxPage() {
  redirect("/transactions");
}
