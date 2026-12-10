"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { MoreVerticalIcon, PlayIcon } from "@hugeicons/core-free-icons";
import { deleteRule, runRule, setRuleActive } from "@/modules/rules/mutations";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ListCard,
  ListItem,
  ListItemActions,
  ListItemContent,
  ListItemDescription,
  ListItemTitle,
} from "@/components/horizon/list";
import { EditRuleDialog } from "./edit-rule-dialog";

export interface RuleRow {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  runOnImport: boolean;
  matchAll: boolean;
  conditions: Array<{ field: string; value: string }>;
  actions: Array<{ type: string; value: string | null }>;
  lastRun: {
    matchedCount: number;
    appliedCount: number;
    error: string | null;
    startedAt: string;
  } | null;
}

export function RuleList({
  rules,
  accounts,
  categories,
  bills,
  tags,
  currencyCode,
}: {
  rules: RuleRow[];
  accounts: Array<{ id: string; name: string }>;
  categories: Array<{ id: string; name: string }>;
  /** To name the bill a `link_bill` (auto-pay) rule pays. */
  bills: Array<{ id: string; name: string }>;
  /** To name the tag an `add_tag` rule adds. */
  tags: Array<{ id: string; name: string }>;
  currencyCode: string;
}) {
  const names = new Map([...categories, ...bills].map((row) => [row.id, row.name]));
  const tagNames = new Map(tags.map((tag) => [tag.id, tag.name]));
  const describeAction = (action: { type: string; value: string | null }) =>
    action.type === "link_bill"
      ? `mark "${(action.value && names.get(action.value)) ?? "a deleted bill"}" paid`
      : action.type === "set_category"
        ? `set category "${(action.value && names.get(action.value)) ?? action.value}"`
        : action.type === "add_tag"
          ? `add tag #${(action.value && tagNames.get(action.value)) ?? "a deleted tag"}`
          : formatAction(action);
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  function act(id: string, action: () => Promise<unknown>, message: string) {
    setBusyId(id);
    startTransition(async () => {
      try {
        await action();
        toast.success(message);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Action failed");
      } finally {
        setBusyId(null);
      }
    });
  }

  return (
    <ListCard>
      {rules.map((rule) => (
        <ListItem key={rule.id} muted={!rule.isActive} className="items-start">
          <ListItemContent>
            <ListItemTitle badge={!rule.isActive ? "Paused" : rule.runOnImport ? "On import" : undefined}>
              {rule.name}
            </ListItemTitle>
            {rule.description && <ListItemDescription>{rule.description}</ListItemDescription>}
            <ListItemDescription className="whitespace-normal [overflow-wrap:anywhere]">
              When {rule.conditions.map(formatCondition).join(rule.matchAll ? " and " : " or ")} — then{" "}
              {rule.actions.map(describeAction).join(", ")}
            </ListItemDescription>
            {rule.lastRun && (
              <ListItemDescription>
                Last run: {rule.lastRun.matchedCount} matched, {rule.lastRun.appliedCount} changed
                {rule.lastRun.error && <span className="text-destructive"> — {rule.lastRun.error}</span>}
              </ListItemDescription>
            )}
          </ListItemContent>
          <ListItemActions>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Run ${rule.name}`}
              disabled={isPending && busyId === rule.id}
              onClick={() => act(rule.id, () => runRule(rule.id), `${rule.name} finished`)}
            >
              <HugeiconsIcon icon={PlayIcon} />
            </Button>
            {/* A bill's auto-pay rule is edited from the bill: the rule dialog
                has no bill action and would drop it on save. */}
            {!rule.actions.some((action) => action.type === "link_bill") && (
              <EditRuleDialog rule={rule} accounts={accounts} categories={categories} tags={tags} currencyCode={currencyCode} />
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" disabled={isPending && busyId === rule.id}>
                  <HugeiconsIcon icon={MoreVerticalIcon} />
                  <span className="sr-only">Rule actions</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() =>
                    act(
                      rule.id,
                      () => setRuleActive(rule.id, !rule.isActive),
                      rule.isActive ? "Rule paused" : "Rule resumed",
                    )
                  }
                >
                  {rule.isActive ? "Pause" : "Resume"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => act(rule.id, () => deleteRule(rule.id), "Rule deleted")}
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </ListItemActions>
        </ListItem>
      ))}
    </ListCard>
  );
}

function formatCondition(condition: { field: string; value: string }) {
  return `${condition.field.replaceAll("_", " ")} "${condition.value}"`;
}

function formatAction(action: { type: string; value: string | null }) {
  return action.value
    ? `${action.type.replaceAll("_", " ")} "${action.value}"`
    : action.type.replaceAll("_", " ");
}
