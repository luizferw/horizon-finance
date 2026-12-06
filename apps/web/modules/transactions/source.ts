/**
 * Where a transaction came from, for the detail sheet and the agent. Pure, so
 * the client sheet and the server tool label it the same way.
 *
 * Open Finance rows carry the sync's provider in their metadata. A row with
 * neither that nor a recurring template is legacy: typed by hand or imported
 * from a file before PRD R10.
 */
export type TransactionSourceKind = "open_finance" | "recurring" | "manual";

export function transactionSource(tx: {
  recurringTransaction: { name: string } | null;
  metadata: Array<{ key: string; value: string }>;
}): { kind: TransactionSourceKind; label: string } {
  const provider = tx.metadata.find((m) => m.key === "open_finance.provider")?.value;
  if (provider) return { kind: "open_finance", label: `Open Finance sync (${provider})` };
  if (tx.recurringTransaction) {
    return { kind: "recurring", label: `Recurring: ${tx.recurringTransaction.name}` };
  }
  return { kind: "manual", label: "Manual entry" };
}
