import { ScreenHeader } from "@/components/horizon/kit";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title?: string;
  /** A short muted line above the title. */
  eyebrow?: string;
  description?: string;
  /** Where the back link goes; secondary screens point at Settings or their tab. */
  back?: { href: string; label: string; mobileOnly?: boolean };
  /** Right-aligned actions (buttons, dialogs). */
  children?: React.ReactNode;
}

/**
 * The header of a secondary screen: the same large title as the four tabs,
 * actions on the right, an optional back link. Kept under its old name so the
 * screens that are only restyled (reports, automations, recurring, …) pick up
 * the new header without each being rewritten.
 */
export function PageHeader({ title, eyebrow, description, back, children }: PageHeaderProps) {
  return (
    <ScreenHeader
      title={title ?? ""}
      eyebrow={eyebrow}
      description={description}
      back={back}
    >
      {children}
    </ScreenHeader>
  );
}

/**
 * A row of context and controls under a header (search, counts, filters).
 * No longer sticky: the large title scrolls away with the content.
 */
export function PageHeaderStrip({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-2.5 px-4 pb-3 lg:px-0">{children}</div>;
}

/** A figure for the strip — value in ink with tabular figures, label muted. */
export function StripStat({
  value,
  label,
  accent,
}: {
  value: React.ReactNode;
  label: string;
  accent?: boolean;
}) {
  return (
    <span className="flex items-baseline gap-1.5 text-[13px] whitespace-nowrap">
      <span className={cn("font-semibold tnum", accent ? "text-ink" : "text-ink-2")}>{value}</span>
      <span className="text-ink-3">{label}</span>
    </span>
  );
}
