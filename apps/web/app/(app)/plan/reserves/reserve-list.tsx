"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { deleteFinancialReserve, updateFinancialReserve } from "@/modules/finance/mutations";
import { formatMoney } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  ListCard,
  ListItem,
  ListItemActions,
  ListItemContent,
  ListItemDescription,
  ListItemLeading,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "@/components/horizon/list";
import { Switch } from "@/components/ui/switch";
import { EditReserveDialog } from "./edit-reserve-dialog";

export interface ReserveRow {
  id: string;
  name: string;
  kind: "hard" | "soft";
  amountMinor: number;
  currencyCode: string;
  isActive: boolean;
}

/**
 * Only an active reserve counts toward safe-to-spend (hard) or a purchase
 * simulation's warnings (soft) — the toggle is the deliberate way to retire
 * one without losing its history to a delete.
 */
export function ReserveList({ reserves }: { reserves: ReserveRow[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();
  const [editingReserve, setEditingReserve] = React.useState<ReserveRow | null>(null);

  function toggleActive(reserve: ReserveRow) {
    setBusyId(reserve.id);
    startTransition(async () => {
      try {
        await updateFinancialReserve(reserve.id, { isActive: !reserve.isActive });
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not update the reserve");
      } finally {
        setBusyId(null);
      }
    });
  }

  function remove(reserve: ReserveRow) {
    setBusyId(reserve.id);
    startTransition(async () => {
      try {
        await deleteFinancialReserve(reserve.id);
        toast.success(`${reserve.name} deleted`);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not delete the reserve");
      } finally {
        setBusyId(null);
      }
    });
  }

  return (
    <>
      <ListCard>
        {reserves.map((reserve) => (
          <ListItem key={reserve.id} muted={!reserve.isActive}>
            <ListItemLeading>
              <Switch
                checked={reserve.isActive}
                disabled={isPending && busyId === reserve.id}
                onCheckedChange={() => toggleActive(reserve)}
                aria-label={`${reserve.isActive ? "Deactivate" : "Activate"} ${reserve.name}`}
              />
            </ListItemLeading>
            <ListItemContent>
              <ListItemTitle>{reserve.name}</ListItemTitle>
              <ListItemDescription>
                {reserve.kind === "hard" ? "Hard — never violated" : "Soft — warns only"}
              </ListItemDescription>
            </ListItemContent>
            <ListItemTrailing>
              <ListItemValue>{formatMoney(reserve.amountMinor, reserve.currencyCode)}</ListItemValue>
            </ListItemTrailing>
            <ListItemActions>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={isPending && busyId === reserve.id}
                onClick={() => setEditingReserve(reserve)}
                aria-label={`Edit ${reserve.name}`}
              >
                <HugeiconsIcon icon={PencilEdit02Icon} className="size-4 text-ink-3" />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={isPending && busyId === reserve.id}
                onClick={() => remove(reserve)}
                aria-label={`Delete ${reserve.name}`}
              >
                <HugeiconsIcon icon={Delete02Icon} className="size-4 text-ink-3" />
              </Button>
            </ListItemActions>
          </ListItem>
        ))}
      </ListCard>
      {editingReserve && (
        <EditReserveDialog
          reserve={editingReserve}
          open={!!editingReserve}
          onOpenChange={(open) => {
            if (!open) setEditingReserve(null);
          }}
        />
      )}
    </>
  );
}
