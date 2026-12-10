import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Panel, PanelLabel } from "./kit";

/**
 * Every list of things in the app — bills, cards, purchases, budgets,
 * accounts, commitments — is built from these parts, so a row looks and
 * behaves the same wherever it appears:
 *
 *   <ListCard label="Bills">
 *     <ListItem>
 *       <ListItemLeading><Dot … /></ListItemLeading>
 *       <ListItemContent>
 *         <ListItemTitle badge="Income">Salary</ListItemTitle>
 *         <ListItemDescription>Due Thu, Dec 10</ListItemDescription>
 *       </ListItemContent>
 *       <ListItemTrailing>
 *         <ListItemValue>R$ 6.000</ListItemValue>
 *         <ListItemNote>Varies</ListItemNote>
 *       </ListItemTrailing>
 *       <ListItemActions>…menu…</ListItemActions>
 *     </ListItem>
 *   </ListCard>
 *
 * The layout rule that keeps a 360px phone intact: the content column is the
 * only part that shrinks (its lines truncate), the value and the actions never
 * wrap under it. Hook-free so server and client components can both use it.
 */

/** A card holding a list, with an optional label row on top. */
export function ListCard({
  label,
  aside,
  href,
  children,
  className,
  listClassName,
}: {
  label?: React.ReactNode;
  aside?: React.ReactNode;
  href?: string;
  children: React.ReactNode;
  className?: string;
  listClassName?: string;
}) {
  return (
    <Panel className={className}>
      {label && (
        <PanelLabel aside={aside} href={href}>
          {label}
        </PanelLabel>
      )}
      <List className={listClassName}>{children}</List>
    </Panel>
  );
}

/** Rows with a rule between each pair. Use bare inside a Panel or a scroll box. */
export function List({ children, className }: { children: React.ReactNode; className?: string }) {
  return <ul className={cn("flex min-w-0 flex-col divide-y divide-line", className)}>{children}</ul>;
}

/** A heading between groups of rows in one list ("December 2026"). */
export function ListGroupLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <li className={cn("pt-4 pb-2 text-[13px] font-medium text-ink-3 first:pt-0", className)}>{children}</li>;
}

/** One row. `muted` greys a paused or inactive thing. */
export function ListItem({
  children,
  className,
  muted,
  selected,
}: {
  children: React.ReactNode;
  className?: string;
  muted?: boolean;
  selected?: boolean;
}) {
  return (
    <li
      data-muted={muted || undefined}
      data-selected={selected || undefined}
      className={cn(
        "group/list-item flex min-h-14 min-w-0 items-center gap-3 py-3 first:pt-0 last:pb-0",
        className,
      )}
    >
      {children}
    </li>
  );
}

const linkArea =
  "-my-1.5 flex min-w-0 flex-1 items-center gap-3 rounded-[14px] py-1.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-ink";

/** Makes the row's main area (leading, content, trailing) one link. */
export function ListItemLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn(linkArea, className)}>
      {children}
    </Link>
  );
}

/** Makes the row's main area one button (pick, toggle, open a sheet). */
export function ListItemButton({
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={cn(linkArea, "hover:bg-raised/40 -mx-2 px-2", className)} {...props}>
      {children}
    </button>
  );
}

/** A dot, avatar or date chip on the left. */
export function ListItemLeading({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("flex shrink-0 items-center", className)}>{children}</span>;
}

/** The title and the lines under it. The only part of a row that shrinks. */
export function ListItemContent({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("flex min-w-0 flex-1 flex-col gap-0.5", className)}>{children}</span>;
}

/** The row's name, truncated to one line, with an optional pill after it. */
export function ListItemTitle({
  children,
  badge,
  className,
}: {
  children: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        className={cn(
          "truncate text-base font-semibold text-ink group-data-[muted]/list-item:text-ink-3",
          className,
        )}
      >
        {children}
      </span>
      {badge && <Pill>{badge}</Pill>}
    </span>
  );
}

/** A muted line under the title, truncated. */
export function ListItemDescription({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("truncate text-[13px] font-medium text-ink-3", className)}>{children}</span>;
}

/** The right-hand column: an amount and a note under it. Never shrinks. */
export function ListItemTrailing({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("flex shrink-0 flex-col items-end gap-0.5 text-right", className)}>{children}</span>;
}

export function ListItemValue({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "text-base font-semibold whitespace-nowrap text-ink tnum group-data-[muted]/list-item:text-ink-3",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function ListItemNote({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("text-xs font-medium whitespace-nowrap text-ink-3", className)}>{children}</span>;
}

/** Buttons or a menu after the value. */
export function ListItemActions({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("-mr-2 flex shrink-0 items-center gap-1", className)}>{children}</span>;
}

/** A small quiet pill: a type, a status, a count. */
export function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-full bg-raised px-2.5 text-xs font-medium whitespace-nowrap text-ink-2",
        className,
      )}
    >
      {children}
    </span>
  );
}
