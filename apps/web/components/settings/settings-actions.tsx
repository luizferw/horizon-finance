"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { signOut } from "@/lib/auth-client";
import { syncConnectionNow } from "@/modules/open-finance/mutations";
import { Button } from "@/components/ui/button";

/** "Sync banks now": runs the existing per-connection sync for each connection, one after another. */
export function SyncBanksButton({ connectionIds }: { connectionIds: string[] }) {
  const router = useRouter();
  const [busy, startTransition] = React.useTransition();
  return (
    <Button
      variant="secondary"
      size="lg"
      className="w-full"
      disabled={busy || connectionIds.length === 0}
      onClick={() =>
        startTransition(async () => {
          let failed = 0;
          for (const id of connectionIds) {
            try {
              await syncConnectionNow(id);
            } catch {
              failed += 1;
            }
          }
          if (failed) toast.error(`${failed} of ${connectionIds.length} banks didn’t sync`);
          else toast.success("Banks synced");
          router.refresh();
        })
      }
    >
      {busy ? "Syncing…" : "Sync banks now"}
    </Button>
  );
}

/** Ends the session on this device; the next sign-in asks for password and code. */
export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await signOut();
        router.push("/login");
        router.refresh();
      }}
      className="flex min-h-12 items-center self-start rounded-full text-base font-semibold text-destructive outline-none focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-40"
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
