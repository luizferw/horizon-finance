/**
 * Money is always integer minor units (paise, cents) plus an ISO 4217
 * currency code. Floating point never touches stored amounts.
 */

const MINOR_UNIT_EXPONENTS: Record<string, number> = {
  INR: 2,
  BRL: 2,
  USD: 2,
  EUR: 2,
  GBP: 2,
  AED: 2,
  SGD: 2,
  AUD: 2,
  CAD: 2,
  JPY: 0,
  KRW: 0,
  KWD: 3,
  BHD: 3,
};

/** Every currency whose exponent is known, keyed by ISO code. Any other code uses 2. */
export function knownMinorUnitExponents(): Readonly<Record<string, number>> {
  return { ...MINOR_UNIT_EXPONENTS };
}

export function minorUnitExponent(currencyCode: string): number {
  return MINOR_UNIT_EXPONENTS[currencyCode.toUpperCase()] ?? 2;
}

/** 123456 (BRL) -> 1234.56 */
export function minorToMajor(amountMinor: number, currencyCode: string): number {
  return amountMinor / 10 ** minorUnitExponent(currencyCode);
}

/** "1234.56" / 1234.56 (BRL) -> 123456. Rounds to the nearest minor unit. */
export function majorToMinor(amountMajor: number, currencyCode: string): number {
  return Math.round(amountMajor * 10 ** minorUnitExponent(currencyCode));
}

export interface FormatMoneyOptions {
  locale?: string;
  /** Always show an explicit +/- sign. */
  signDisplay?: "auto" | "always" | "never" | "exceptZero";
  /** Drop decimals when the amount is whole (₹1,200 instead of ₹1,200.00). */
  compactDecimals?: boolean;
}

// "en-IN" used to be the default here, but that baked a single country's
// formatting (lakh grouping) into a shared, currency-agnostic utility. The
// product now supports multiple user locales (see user_settings.locale), so
// callers that have a user in scope must always pass `options.locale`
// explicitly. "en-US" is kept only as a neutral, universally-supported ICU
// fallback for callers with no user context (e.g. scripts, tests).
export function formatMoney(
  amountMinor: number,
  currencyCode: string,
  options: FormatMoneyOptions = {},
): string {
  const { locale = "en-US", signDisplay = "auto", compactDecimals = true } = options;
  const exponent = minorUnitExponent(currencyCode);
  const major = minorToMajor(amountMinor, currencyCode);
  const isWhole = amountMinor % 10 ** exponent === 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencyCode,
    signDisplay,
    minimumFractionDigits: compactDecimals && isWhole ? 0 : exponent,
    maximumFractionDigits: exponent,
  }).format(major);
}
