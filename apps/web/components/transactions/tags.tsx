"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { addTags, createTag, deleteTag, removeTags, updateTag } from "@/modules/tags/mutations";
import { Dot, chipClass, chipStyle } from "@/components/horizon/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export interface TagOption {
  id: string;
  name: string;
  color: string | null;
  transactionCount?: number;
}

export const TAGS_QUERY_KEY = ["tags"] as const;

/**
 * The user's tags, kept in the query cache so every picker on the screen sees a
 * tag the moment another one creates, renames or deletes it.
 */
export function useTags(initial: TagOption[]) {
  return useQuery({
    queryKey: TAGS_QUERY_KEY,
    queryFn: async () => {
      const res = await fetch("/api/tags");
      if (!res.ok) throw new Error("Failed to load tags");
      return ((await res.json()) as { data: TagOption[] }).data;
    },
    initialData: initial,
    staleTime: 30_000,
  });
}

/** "#Trip" — how a tag reads inline, so it is never mistaken for a category. */
export function tagLabel(name: string) {
  return `#${name}`;
}

/**
 * One transaction's tags as toggle chips, plus "New tag". Tapping a chip puts
 * the tag on or takes it off right away; there is nothing to save.
 */
export function TransactionTagPicker({
  transactionId,
  current,
  tags,
  onChanged,
}: {
  transactionId: string;
  current: TagOption[];
  tags: TagOption[];
  onChanged: () => void;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = React.useState(false);
  const [draft, setDraft] = React.useState<string | null>(null);
  const on = new Set(current.map((t) => t.id));

  async function run(action: () => Promise<unknown>, message?: string) {
    setBusy(true);
    try {
      await action();
      if (message) toast.success(message);
      await queryClient.invalidateQueries({ queryKey: TAGS_QUERY_KEY });
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That didn’t work");
    } finally {
      setBusy(false);
    }
  }

  function toggle(tag: TagOption) {
    void run(() =>
      on.has(tag.id)
        ? removeTags({ ids: [transactionId], tagIds: [tag.id] })
        : addTags({ ids: [transactionId], tagIds: [tag.id] }),
    );
  }

  function createAndAdd() {
    const name = draft?.trim();
    if (!name) return;
    void run(async () => {
      const tag = await createTag({ name });
      await addTags({ ids: [transactionId], tagIds: [tag.id] });
      setDraft(null);
    }, `Tagged ${tagLabel(name)}`);
  }

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[13px] font-medium text-ink-3" id={`tags-${transactionId}`}>Tags</p>
      <div role="group" aria-labelledby={`tags-${transactionId}`} className="flex flex-wrap gap-2">
        {tags.map((tag) => {
          const selected = on.has(tag.id);
          return (
            <button
              key={tag.id}
              type="button"
              disabled={busy}
              aria-pressed={selected}
              onClick={() => toggle(tag)}
              className={chipClass(selected, true)}
              style={chipStyle(selected, tag.color, tag.name)}
            >
              <Dot color={tag.color} seed={tag.name} size={8} />
              {tagLabel(tag.name)}
            </button>
          );
        })}
        {draft === null ? (
          <button type="button" disabled={busy} onClick={() => setDraft("")} className={chipClass(false)}>
            + New tag
          </button>
        ) : (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              createAndAdd();
            }}
          >
            <Input
              autoFocus
              value={draft}
              maxLength={60}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
              placeholder="e.g. Trip to Floripa"
              aria-label="New tag name"
              className="h-9 w-48"
            />
            <Button type="submit" size="sm" disabled={busy || !draft.trim()}>
              Add
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

/** Rename or delete tags. Deleting takes the tag off every transaction and out of every rule. */
export function ManageTagsDialog({
  open,
  onOpenChange,
  tags,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tags: TagOption[];
  onChanged: () => void;
}) {
  const queryClient = useQueryClient();
  const [names, setNames] = React.useState<Record<string, string>>({});
  const [confirming, setConfirming] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function run(id: string, action: () => Promise<unknown>, message: string) {
    setBusyId(id);
    try {
      await action();
      toast.success(message);
      await queryClient.invalidateQueries({ queryKey: TAGS_QUERY_KEY });
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That didn’t work");
    } finally {
      setBusyId(null);
      setConfirming(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="lg:max-w-md">
        <DialogHeader>
          <DialogTitle>Tags</DialogTitle>
          <DialogDescription>
            Rename a tag, or delete it: it comes off every transaction and out of every rule that adds it.
          </DialogDescription>
        </DialogHeader>
        {tags.length === 0 ? (
          <p className="text-sm text-ink-2">No tags yet. Add one from a transaction.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {tags.map((tag) => {
              const draft = names[tag.id] ?? tag.name;
              const renamed = draft.trim() && draft.trim() !== tag.name;
              return (
                <li key={tag.id} className="flex items-center gap-2">
                  <Dot color={tag.color} seed={tag.name} size={10} />
                  <Input
                    value={draft}
                    maxLength={60}
                    aria-label={`Name of ${tag.name}`}
                    onChange={(e) => setNames((prev) => ({ ...prev, [tag.id]: e.target.value }))}
                    className="h-9 min-w-0 flex-1"
                  />
                  <span className="w-10 shrink-0 text-right text-xs text-ink-3 tabular-nums" title="Transactions">
                    {tag.transactionCount ?? 0}
                  </span>
                  {renamed ? (
                    <Button
                      size="sm"
                      disabled={busyId === tag.id}
                      onClick={() => run(tag.id, () => updateTag(tag.id, { name: draft.trim() }), "Tag renamed")}
                    >
                      Save
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant={confirming === tag.id ? "destructive" : "ghost"}
                      disabled={busyId === tag.id}
                      onClick={() =>
                        confirming === tag.id
                          ? run(tag.id, () => deleteTag(tag.id), `${tagLabel(tag.name)} deleted`)
                          : setConfirming(tag.id)
                      }
                    >
                      {confirming === tag.id ? "Confirm" : "Delete"}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
