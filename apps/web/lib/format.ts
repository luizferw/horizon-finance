import { formatMoney as formatMoneyRaw, fromIsoDate, type FormatMoneyOptions } from "@horizon/domain";

/**
 * Money formatting for the web app.
 *
 * `@horizon/domain` stays free of any environment lookup, so the deployment
 * default is applied here, at the boundary, rather than inside the pure
 * package. An explicit `locale` from the caller always wins.
 */
export function formatMoney(
  amountMinor: number,
  currencyCode: string,
  options: FormatMoneyOptions = {},
): string {
  return formatMoneyRaw(amountMinor, currencyCode, {
    ...options,
    locale: options.locale ?? DEFAULT_LOCALE,
  });
}

/** "+R$ 1.234,56" with an explicit sign — the standard amount rendering. */
export function formatAmount(
  amountMinor: number,
  currencyCode: string,
  locale?: string,
): string {
  return formatMoney(amountMinor, currencyCode, {
    locale,
    signDisplay: amountMinor > 0 ? "always" : "auto",
  });
}

/** Unsigned amount for totals/targets. */
export function formatAbsAmount(
  amountMinor: number,
  currencyCode: string,
  locale?: string,
): string {
  return formatMoney(Math.abs(amountMinor), currencyCode, { locale });
}

/**
 * Locale used whenever a call site has no user locale in scope.
 *
 * Per-user locale lives in `user_settings.locale` and is passed explicitly by
 * call sites that have a user loaded. On a self-hosted single-user install the
 * deployment-wide default is what actually decides how most of the app reads,
 * so it is configurable rather than frozen to one country. It must be a
 * `NEXT_PUBLIC_` variable because client components format money and dates too.
 */
const DEFAULT_LOCALE = process.env.NEXT_PUBLIC_HORIZON_LOCALE || "pt-BR";

// Intl.DateTimeFormat construction is comparatively expensive, so instances
// are memoized per locale instead of being built on every call (as a
// module-level singleton would if we simply moved the locale into the
// function body) or once per invocation.
const dateFormatCache = new Map<string, Intl.DateTimeFormat>();
const dateFormatShortCache = new Map<string, Intl.DateTimeFormat>();
const dateFormatCompactCache = new Map<string, Intl.DateTimeFormat>();
const monthFormatCache = new Map<string, Intl.DateTimeFormat>();

function getDateFormat(locale: string): Intl.DateTimeFormat {
  let format = dateFormatCache.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    dateFormatCache.set(locale, format);
  }
  return format;
}

function getDateFormatShort(locale: string): Intl.DateTimeFormat {
  let format = dateFormatShortCache.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "short",
    });
    dateFormatShortCache.set(locale, format);
  }
  return format;
}

function getDateFormatCompact(locale: string): Intl.DateTimeFormat {
  let format = dateFormatCompactCache.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "short",
      year: "2-digit",
    });
    dateFormatCompactCache.set(locale, format);
  }
  return format;
}

function getMonthFormat(locale: string): Intl.DateTimeFormat {
  let format = monthFormatCache.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      month: "short",
      year: "numeric",
    });
    monthFormatCache.set(locale, format);
  }
  return format;
}

/** "05 Jun 2026" from an ISO date string. */
export function formatDate(iso: string, locale: string = DEFAULT_LOCALE): string {
  return getDateFormat(locale).format(fromIsoDate(iso));
}

/** "05 Jun" for dense tables. */
export function formatDateShort(iso: string, locale: string = DEFAULT_LOCALE): string {
  return getDateFormatShort(locale).format(fromIsoDate(iso));
}

/**
 * "05 Jun 26" — for a dense table that still spans years. Without the year, a
 * row from a past year reads as this year's, which is worse than the two
 * characters it costs.
 */
export function formatDateCompact(iso: string, locale: string = DEFAULT_LOCALE): string {
  return getDateFormatCompact(locale).format(fromIsoDate(iso));
}

/** "Jun 2026" from "2026-06" or a full ISO date. */
export function formatMonth(isoMonth: string, locale: string = DEFAULT_LOCALE): string {
  return getMonthFormat(locale).format(fromIsoDate(`${isoMonth.slice(0, 7)}-01`));
}

export function formatRelativeDays(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

/*
 * Day labels for the English copy of the app ("Wed, Dec 10"). Money keeps the
 * user's locale; dates in running text follow the language of the sentence
 * around them, so these are fixed to en-US rather than the deployment default.
 */
const dayFormats = {
  dayMonth: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }),
  weekdayDayMonth: new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" }),
  weekdayDayMonthYear: new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }),
  longWeekday: new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric" }),
  monthName: new Intl.DateTimeFormat("en-US", { month: "long" }),
  monthYear: new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" }),
};

/** "Dec 10". */
export function formatDayMonth(iso: string): string {
  return dayFormats.dayMonth.format(fromIsoDate(iso));
}

/** "Wed, Dec 10". */
export function formatWeekdayDay(iso: string): string {
  return dayFormats.weekdayDayMonth.format(fromIsoDate(iso));
}

/** "Friday, Dec 5". */
export function formatLongDay(iso: string): string {
  return dayFormats.longWeekday.format(fromIsoDate(iso));
}

/** "December". */
export function formatMonthName(iso: string): string {
  return dayFormats.monthName.format(fromIsoDate(iso));
}

/** "Aug 2027". */
export function formatMonthYear(iso: string): string {
  return dayFormats.monthYear.format(fromIsoDate(iso));
}

/**
 * "Today", "Yesterday", or "Wed, Dec 3, 2026" — for grouping a list by day.
 * The year is always there: a ledger runs back across years, and a bare
 * "Dec 3" can't say which one.
 */
export function formatDayHeading(iso: string, todayIso: string, yesterdayIso: string): string {
  if (iso === todayIso) return "Today";
  if (iso === yesterdayIso) return "Yesterday";
  return dayFormats.weekdayDayMonthYear.format(fromIsoDate(iso));
}
