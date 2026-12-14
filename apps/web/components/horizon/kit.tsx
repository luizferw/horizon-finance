import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  ListItemContent,
  ListItemDescription,
  ListItemLeading,
  ListItemNote,
  ListItemTitle,
  ListItemTrailing,
  ListItemValue,
} from "./list";

/**
 * The Horizon kit: the handful of shapes every screen is built from, taken
 * straight from the approved frames (design/jsx). Hook-free so server and
 * client components can both use it.
 *
 * Colour rule: the only hue that ever reaches these components is a category's
 * own colour, passed in as `color`. Everything else is ink on graphite.
 */

/** The logo: a filled dot resting above a rounded horizontal bar. */
export function HorizonMark({
  size = 40,
  className,
}: {
  size?: 28 | 40 | 64;
  className?: string;
}) {
  const geometry = {
    28: { dot: 8, bar: 4, gap: 2 },
    40: { dot: 10, bar: 5, gap: 3 },
    64: { dot: 17, bar: 8, gap: 5 },
  }[size];
  return (
    <span
      aria-hidden
      className={cn("flex shrink-0 flex-col items-center justify-end", className)}
      style={{ width: size, height: size, gap: geometry.gap }}
    >
      <span className="rounded-full bg-ink" style={{ width: geometry.dot, height: geometry.dot }} />
      <span className="w-full rounded-full bg-ink" style={{ height: geometry.bar }} />
    </span>
  );
}

/**
 * The large title at the top of a screen, with an optional muted line above it
 * ("Friday, Dec 5"), an optional back link, and actions on the right.
 */
export function ScreenHeader({
  title,
  eyebrow,
  description,
  back,
  children,
  className,
}: {
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  description?: React.ReactNode;
  back?: { href: string; label: string; mobileOnly?: boolean };
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("px-5 pt-5 pb-4 lg:px-0 lg:pt-0 lg:pb-5", className)}>
      {back && (
        <Link
          href={back.href}
          className={cn(
            "-ml-1 mb-3 inline-flex min-h-12 items-center gap-1 rounded-full px-1 text-base font-medium text-ink-2 outline-none hover:text-ink lg:mb-4 lg:min-h-0",
            back.mobileOnly && "lg:hidden",
          )}
        >
          <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 6l-6 6 6 6" />
          </svg>
          {back.label}
        </Link>
      )}
      {eyebrow && <p className="mb-0.5 text-[13px] font-medium text-ink-3">{eyebrow}</p>}
      {/* Actions centre on the title's line, not its baseline: a 48px pill
          bottom-aligned with a 38px title sat visibly higher than the word. */}
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h1 className="min-w-min text-title text-ink [overflow-wrap:break-word]">{title}</h1>
        {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
      </div>
      {description && (
        <p className="mt-2 max-w-prose text-[15px] leading-snug text-ink-2">{description}</p>
      )}
    </header>
  );
}

/** The body of a screen: cards 16 from the edges and 12 apart on a phone. */
export function ScreenBody({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("flex flex-col gap-3 px-4 lg:gap-4 lg:px-0", className)}>{children}</div>;
}

/** A card: one subject, graphite on black, radius 24. */
export function Panel({
  children,
  className,
  as: Tag = "section",
  ...props
}: {
  children: React.ReactNode;
  className?: string;
  as?: "section" | "div" | "article" | "li";
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={cn("flex flex-col gap-3 rounded-[24px] bg-card p-[18px] lg:p-6", className)} {...props}>
      {children}
    </Tag>
  );
}

/** The muted label at the top of a card, with an optional quiet link or note on the right. */
export function PanelLabel({
  children,
  aside,
  href,
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
  href?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-[13px] font-medium text-ink-3">{children}</h2>
      {aside &&
        (href ? (
          <Link href={href} className="rounded-sm text-[13px] font-medium text-ink-2 hover:text-ink">
            {aside}
          </Link>
        ) : (
          <span className="text-[13px] font-medium text-ink-2">{aside}</span>
        ))}
    </div>
  );
}

/** A thin rule inside a card. */
export function Rule({ className }: { className?: string }) {
  return <hr className={cn("h-px w-full border-0 bg-line", className)} />;
}

/** Label on the left in ink-2, value on the right in ink. */
export function KeyValue({
  label,
  value,
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center justify-between gap-3 text-base", className)}>
      <span className="max-w-[60%] shrink-0 truncate text-ink-2">{label}</span>
      {/* The value is what may be long (a list of banks): it wraps, never
          pushes past the card's edge. */}
      <span className="min-w-0 text-right font-semibold text-ink tnum [overflow-wrap:anywhere]">{value}</span>
    </div>
  );
}

/**
 * A two-line row: what it is and when, on the left; the amount (with an
 * optional note under it) on the right. `leading` takes a category avatar.
 * Shorthand for the parts in `./list` — use those directly when a row needs
 * a badge or actions.
 */
export function ItemRow({
  title,
  subtitle,
  value,
  note,
  leading,
  muted,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  value?: React.ReactNode;
  note?: React.ReactNode;
  leading?: React.ReactNode;
  muted?: boolean;
  className?: string;
}) {
  return (
    <div data-muted={muted || undefined} className={cn("group/list-item flex w-full min-w-0 items-center gap-3 text-left", className)}>
      {leading && <ListItemLeading>{leading}</ListItemLeading>}
      <ListItemContent>
        <ListItemTitle>{title}</ListItemTitle>
        {subtitle && <ListItemDescription>{subtitle}</ListItemDescription>}
      </ListItemContent>
      {(value !== undefined || note) && (
        <ListItemTrailing>
          {value !== undefined && <ListItemValue>{value}</ListItemValue>}
          {note && <ListItemNote>{note}</ListItemNote>}
        </ListItemTrailing>
      )}
    </div>
  );
}

/** Items stacked with a rule between each pair. */
export function RuleList({
  children,
  className,
  gap = "gap-3",
}: {
  children: React.ReactNode;
  className?: string;
  gap?: string;
}) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <div className={cn("flex flex-col", gap, className)}>
      {items.map((child, i) => (
        <React.Fragment key={i}>
          {i > 0 && <Rule />}
          {child}
        </React.Fragment>
      ))}
    </div>
  );
}

const NEUTRAL = "#8E8E93";

/**
 * The palette a category falls back to when it has no colour of its own (most
 * synced categories don't). Allot's area colours plus two; picked by a stable
 * hash of the category's name so a category keeps its colour everywhere.
 */
const PALETTE = ["#0A84FF", "#FF9F0A", "#FF375F", "#BF5AF2", "#5E5CE6", "#30B0A0", "#64D2FF", "#AC8E68"];

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * A category's colour: its own hex when it has one, else a stable palette
 * colour from `seed` (the category's name), else neutral grey for "none".
 */
export function categoryColor(color: string | null | undefined, seed?: string | null): string {
  if (color && /^#[0-9a-f]{6}$/i.test(color)) return color;
  if (seed) return PALETTE[hash(seed) % PALETTE.length]!;
  return NEUTRAL;
}

/** The category dot. */
export function Dot({
  color,
  seed,
  size = 10,
  className,
}: {
  color?: string | null;
  seed?: string | null;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("inline-block shrink-0 rounded-full", className)}
      style={{ width: size, height: size, background: color === "ink" ? "var(--ink)" : categoryColor(color, seed) }}
    />
  );
}

/** The 40px avatar of a row: the category's colour at 18% with its dot inside. */
export function CategoryAvatar({ color, seed }: { color?: string | null; seed?: string | null }) {
  const c = categoryColor(color, seed);
  return (
    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full" style={{ background: `${c}2E` }}>
      <span className="size-2.5 rounded-full" style={{ background: c }} />
    </span>
  );
}

/**
 * A thin 6px progress bar. `ratio` is the engine's own 0–1 figure; the fill is
 * the category's colour or ink when there is none.
 */
export function Bar({
  ratio,
  color,
  seed,
  label,
}: {
  ratio: number;
  /** A category's colour; with neither it nor `seed` the bar is ink. */
  color?: string | null;
  seed?: string | null;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0)) * 100;
  return (
    <div
      role="img"
      aria-label={label}
      className="h-1.5 w-full overflow-hidden rounded-[4px] bg-soft"
    >
      <span
        className="grow-x block h-full rounded-[4px]"
        style={{ width: `${pct}%`, background: color || seed ? categoryColor(color, seed) : "var(--ink)" }}
      />
    </div>
  );
}

const chipBase =
  "press inline-flex h-[42px] shrink-0 items-center gap-2 rounded-full px-4 text-[13px] whitespace-nowrap outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** Chip classes: neutral selected is white; a category chip selected tints with its colour. */
export function chipClass(selected: boolean, tinted = false) {
  if (selected && tinted) return cn(chipBase, "border font-semibold text-ink");
  return cn(
    chipBase,
    selected ? "bg-ink font-semibold text-black" : "bg-raised font-medium text-ink hover:bg-soft",
  );
}

export function chipStyle(selected: boolean, color?: string | null, seed?: string | null): React.CSSProperties | undefined {
  if (!selected || (!color && !seed)) return undefined;
  const c = categoryColor(color, seed);
  return { background: `${c}33`, borderColor: c };
}

/** A chip that navigates. */
export function ChipLink({
  href,
  selected = false,
  children,
  replace,
}: {
  href: string;
  selected?: boolean;
  children: React.ReactNode;
  replace?: boolean;
}) {
  return (
    <Link
      href={href}
      replace={replace}
      aria-current={selected ? "page" : undefined}
      className={chipClass(selected)}
    >
      {children}
    </Link>
  );
}

/** A row of chips that scrolls sideways on a phone. */
export function ChipRow({ children, className, label }: { children: React.ReactNode; className?: string; label?: string }) {
  return (
    <div
      role={label ? "group" : undefined}
      aria-label={label}
      className={cn("scrollbar-none flex gap-2 overflow-x-auto px-4 pb-3 lg:px-0", className)}
    >
      {children}
    </div>
  );
}

/** The quiet pill in a header ("Can I afford?"). */
export const quietPillClass =
  "press inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-raised px-[18px] text-[13px] font-semibold text-ink outline-none hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:px-5";

/** The round 48px header button (search, settings). */
export const roundButtonClass =
  "press flex size-12 shrink-0 items-center justify-center rounded-full bg-raised text-ink-2 outline-none hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** The search glyph of the frames: a stroked ring. */
export function SearchGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg aria-hidden width={size + 4} height={size + 4} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <circle cx="9" cy="9" r="6.5" />
      <path d="M14 14l3.5 3.5" />
    </svg>
  );
}

/** Empty state: the mark, a heading, one honest sentence, optional action. */
export function EmptyState({
  title,
  children,
  action,
  className,
}: {
  title: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-6 py-16 text-center lg:py-24", className)}>
      <HorizonMark size={40} />
      <p className="text-heading text-ink">{title}</p>
      {children && <p className="max-w-sm text-base text-ink-2">{children}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

/** A big tight number. */
export function BigNumber({
  children,
  size = "number",
  className,
}: {
  children: React.ReactNode;
  size?: "display" | "number" | "title";
  className?: string;
}) {
  return (
    <p
      className={cn(
        "text-ink tnum",
        // Sized to the phone's width so a six-figure amount still fits a 360px card.
        size === "display" && "text-[clamp(2.5rem,12vw,4rem)] leading-none font-semibold tracking-[-2px] lg:tracking-[-3px]",
        size === "number" && "text-[clamp(2rem,10vw,3rem)] leading-[1.05] font-semibold tracking-[-1.5px] lg:tracking-[-2px]",
        size === "title" && "text-[2rem] leading-[1.1] font-semibold tracking-[-1.2px]",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** The title, one honest sentence and an action at the top of a secondary screen's body. */
export function SectionHeader({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-heading text-ink">{title}</h2>
        {description && <p className="mt-1 max-w-prose text-[15px] leading-snug text-ink-2">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
