/**
 * Pure translation from Pluggy payloads to Horizon facts.
 *
 * Nothing here performs IO. Everything returns integer minor units and
 * `YYYY-MM-DD` calendar days, which is the only shape the rest of the system
 * accepts. The adapter in `apps/web` decides what to persist; this file decides
 * what the numbers *mean*.
 */
import { isCardPaymentCategory } from "./categories";
import type {
  PluggyAccount,
  PluggyBill,
  PluggyTransaction,
} from "./wire";

/**
 * Resolving the minor-unit exponent is the caller's job so this package stays
 * free of a dependency on `@horizon/domain` (see the package boundaries in
 * CLAUDE.md). The web adapter passes `minorUnitExponent` from there.
 */
export interface NormalizeContext {
  minorUnitExponent(currencyCode: string): number;
  /** Used when Pluggy omits the currency on a record. */
  defaultCurrencyCode: string;
  /** Defaults to Brazil's fixed UTC-3. */
  utcOffsetMinutes?: number;
}

/** Brazil runs at UTC-3 year round; the daylight-saving rule was repealed in 2019. */
export const BRAZIL_UTC_OFFSET_MINUTES = -180;

/* -------------------------------------------------------------------------- */
/* Money                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Expand a JS number into plain decimal notation without losing digits.
 *
 * `String(value)` yields the shortest decimal that round-trips to the same
 * double, which for a value parsed out of JSON is exactly the literal Pluggy
 * wrote. Working from that text instead of from arithmetic is what keeps
 * `10000.76` from becoming `1000075` minor units.
 */
function toPlainDecimalString(value: number): string {
  const text = String(value);
  if (!/e/i.test(text)) return text;

  const [mantissa = "0", exponentText = "0"] = text.split(/e/i);
  const exponent = Number(exponentText);
  const negative = mantissa.startsWith("-");
  const unsigned = negative ? mantissa.slice(1) : mantissa;
  const [integerPart = "0", fractionPart = ""] = unsigned.split(".");
  const digits = integerPart + fractionPart;
  const pointIndex = integerPart.length + exponent;

  let plain: string;
  if (pointIndex <= 0) {
    plain = `0.${"0".repeat(-pointIndex)}${digits}`;
  } else if (pointIndex >= digits.length) {
    plain = digits + "0".repeat(pointIndex - digits.length);
  } else {
    plain = `${digits.slice(0, pointIndex)}.${digits.slice(pointIndex)}`;
  }
  return negative ? `-${plain}` : plain;
}

/**
 * Pluggy sends money as a float in major units (`142.41`). Horizon stores
 * integer minor units, so this is the single most dangerous conversion in the
 * integration: an off-by-one cent here is a wrong balance forever.
 *
 * Rounding is half-away-from-zero on the magnitude, so -0.005 and 0.005 both
 * round to one minor unit rather than the asymmetric behaviour of `Math.round`.
 * In practice Pluggy never sends more precision than the currency has.
 */
export function amountToMinor(amount: number, exponent: number): number {
  if (!Number.isFinite(amount)) {
    throw new Error(`amount must be a finite number, received ${String(amount)}`);
  }
  if (!Number.isInteger(exponent) || exponent < 0 || exponent > 4) {
    throw new Error(`minor unit exponent out of range: ${String(exponent)}`);
  }

  const text = toPlainDecimalString(amount);
  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  const [integerPart = "0", fractionPart = ""] = unsigned.split(".");

  const kept = fractionPart.slice(0, exponent).padEnd(exponent, "0");
  const dropped = fractionPart.slice(exponent);
  let magnitude = Number(`${integerPart}${kept}`);
  if (dropped.charCodeAt(0) >= /* "5" */ 53) magnitude += 1;

  if (!Number.isSafeInteger(magnitude)) {
    throw new Error(`amount ${text} does not fit in a safe integer of minor units`);
  }
  return negative ? -magnitude : magnitude;
}

function optionalAmountToMinor(
  amount: number | null | undefined,
  exponent: number,
): number | null {
  return amount === null || amount === undefined ? null : amountToMinor(amount, exponent);
}

/* -------------------------------------------------------------------------- */
/* Dates                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Reduce a Pluggy ISO8601 timestamp to the Brazilian calendar day.
 *
 * Pluggy documents these as UTC and tells integrators to shift to GMT-3, but it
 * sends a plain date as midnight UTC. Shifting that would move every posted
 * transaction one day earlier, so an exact midnight is read as a date rather
 * than an instant. A timestamp with a real time of day is a genuine instant and
 * does get shifted.
 */
export function brazilianCalendarDay(
  isoTimestamp: string,
  utcOffsetMinutes: number = BRAZIL_UTC_OFFSET_MINUTES,
): string {
  const instant = new Date(isoTimestamp);
  if (Number.isNaN(instant.getTime())) {
    throw new Error(`invalid ISO timestamp: ${isoTimestamp}`);
  }
  const isMidnightUtc =
    instant.getUTCHours() === 0 &&
    instant.getUTCMinutes() === 0 &&
    instant.getUTCSeconds() === 0 &&
    instant.getUTCMilliseconds() === 0;

  const shifted = isMidnightUtc
    ? instant
    : new Date(instant.getTime() + utcOffsetMinutes * 60_000);
  return shifted.toISOString().slice(0, 10);
}

function dayOfMonth(
  isoTimestamp: string | null | undefined,
  utcOffsetMinutes?: number,
): number | null {
  if (!isoTimestamp) return null;
  const day = Number(brazilianCalendarDay(isoTimestamp, utcOffsetMinutes).slice(8, 10));
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
}

/* -------------------------------------------------------------------------- */
/* Accounts                                                                   */
/* -------------------------------------------------------------------------- */

export type NormalizedAccountKind = "bank" | "credit";

export interface NormalizedAccount {
  externalId: string;
  /**
   * `bank` or `credit`, which is all the sign convention needs to know.
   * Deliberately coarse: everything that is not CREDIT behaves like a bank
   * account as far as amounts go.
   */
  kind: NormalizedAccountKind;
  /**
   * The provider's own type, uppercased and unflattened — INVESTMENT and LOAN
   * are not banks, and collapsing them into `kind` is how one would end up
   * modelled as a checking account.
   */
  providerType: string;
  subtype: string | null;
  name: string;
  /** Account number, or the last four digits for a card. */
  numberMask: string | null;
  currencyCode: string;
  /**
   * Signed integer minor units. Pluggy reports a card's open bill as a positive
   * debt; Horizon models a card as a liability, so it is negated here.
   */
  balanceMinor: number;
  creditLimitMinor: number | null;
  availableCreditMinor: number | null;
  minimumPaymentMinor: number | null;
  closingDay: number | null;
  dueDay: number | null;
  brand: string | null;
}

export function accountKindOf(account: PluggyAccount): NormalizedAccountKind {
  return account.type.toUpperCase() === "CREDIT" ? "credit" : "bank";
}

export function normalizeAccount(
  account: PluggyAccount,
  context: NormalizeContext,
): NormalizedAccount {
  const currencyCode = (account.currencyCode ?? context.defaultCurrencyCode).toUpperCase();
  const exponent = context.minorUnitExponent(currencyCode);
  const kind = accountKindOf(account);
  const credit = account.creditData ?? null;

  const reportedBalanceMinor = amountToMinor(account.balance, exponent);

  return {
    externalId: account.id,
    kind,
    providerType: account.type.toUpperCase(),
    subtype: account.subtype ?? null,
    name: (account.name ?? account.marketingName ?? "Account").trim(),
    numberMask: account.number?.trim() || null,
    currencyCode,
    balanceMinor: kind === "credit" ? -reportedBalanceMinor : reportedBalanceMinor,
    creditLimitMinor: optionalAmountToMinor(credit?.creditLimit, exponent),
    availableCreditMinor: optionalAmountToMinor(credit?.availableCreditLimit, exponent),
    minimumPaymentMinor: optionalAmountToMinor(credit?.minimumPayment, exponent),
    closingDay: dayOfMonth(credit?.balanceCloseDate, context.utcOffsetMinutes),
    dueDay: dayOfMonth(credit?.balanceDueDate, context.utcOffsetMinutes),
    brand: credit?.brand ?? null,
  };
}

/* -------------------------------------------------------------------------- */
/* Transactions                                                               */
/* -------------------------------------------------------------------------- */

export interface NormalizedInstallment {
  number: number;
  total: number;
  totalAmountMinor: number | null;
  /**
   * The day the purchase was made, as the issuer reports it on every parcel.
   * It is what identifies the purchase: a parcel's own date is when it was
   * posted, and issuers post future parcels early (Inter, when anticipated) or
   * each in its own month (a Pix in instalments).
   */
  purchaseDate: string | null;
}

export interface NormalizedTransaction {
  kind: "transaction";
  externalId: string;
  /** Only income and expense: a transfer needs a counterparty we cannot infer. */
  type: "income" | "expense";
  /**
   * `posted` counts toward the account balance and `pending` does not, so this
   * field decides whether a row moves the ledger. Neither waits for a person:
   * since PRD R10 the bank is the only source of rows and what it sends is
   * final. See `statusFor`.
   */
  status: "posted" | "pending";
  date: string;
  /** Signed to satisfy the ledger CHECK: income > 0, expense < 0. */
  amountMinor: number;
  currencyCode: string;
  description: string;
  rawDescription: string | null;
  merchant: string | null;
  providerCategory: string | null;
  /** The bill (fatura) this charge will settle in, when Pluggy links one. */
  billExternalId: string | null;
  /**
   * `YYYY-MM`, the due month of the bill the issuer expects this charge on.
   * Set for a parcel listed ahead of its own bill (Inter lists all four parcels
   * of a 4x purchase the day it is made); its posting date says nothing about
   * which statement it lands on.
   */
  billForecastMonth: string | null;
  installment: NormalizedInstallment | null;
  /**
   * A bank outflow that looks like a credit-card bill payment. Recorded as a
   * hint only: pairing the two legs into a transfer is reconciliation proper
   * (PRD §14, §29) and is not attempted during a sync.
   */
  cardPaymentCandidate: boolean;
}

export interface SkippedTransaction {
  kind: "skipped";
  externalId: string;
  reason: "card_payment_leg" | "zero_amount";
  date: string;
  /** What the bank called it, for a card credit that ends up booked on its own. */
  description?: string | null;
  /** The bill the credit sits on, for checking a bill against its own rows. */
  billExternalId?: string | null;
  /**
   * Positive magnitude. A skipped bill payment is not booked on the card, but it
   * has to be remembered: it is the evidence that lets the matching bank outflow
   * be recognised as a transfer rather than an expense (PRD R4, R5).
   */
  amountMinor: number;
}

export type NormalizedTransactionResult = NormalizedTransaction | SkippedTransaction;

const CARD_PAYMENT_HINTS = [
  "pagamento de fatura",
  "pagamento fatura",
  "pagto fatura",
  "pgto fatura",
  "pagamento cartao",
  "pagamento de cartao",
  "pagto cartao",
  "pgto cartao",
  "fatura cartao",
  "credit card payment",
];

function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/**
 * Does a credit on a card read as the bill being paid ("Pagamento recebido",
 * "PAGAMENTO ON LINE", "DEB. AUTOM. DE FATURA EM C/C"), rather than money
 * coming back (a refund, cashback, points redeemed, an IOF reversal)?
 */
export function looksLikeCardCreditPayment(description: string): boolean {
  const normalized = stripDiacritics(description.toLowerCase()).replace(/\s+/g, " ").trim();
  return /\b(pagamento|pagamentos|pagto|pgto)\b/.test(normalized) || /\bfatura\b/.test(normalized);
}

export function looksLikeCardBillPayment(description: string): boolean {
  const normalized = stripDiacritics(description.toLowerCase()).replace(/\s+/g, " ").trim();
  return CARD_PAYMENT_HINTS.some((hint) => normalized.includes(hint));
}

/**
 * Where a provider row lands in the ledger's status enum.
 *
 * Settled rows are `posted`: final on arrival, with no review step (PRD R10).
 *
 * The mapping is asymmetric on purpose. On a bank account PENDING is an
 * authorization that may never settle, or may settle at another amount, so it
 * stays out of the balance — the real bank balance already reflects the hold,
 * and counting the row too would double count it (PRD R3). It is provider
 * state, not a question for the user: a later sync re-reads it and moves it to
 * `posted` once the bank settles it.
 *
 * On a card, PENDING means the charge sits on the open invoice or is a future
 * installment. That purchase already happened: PRD R4 makes it an economic
 * expense dated at the purchase, not a projection. Booking it as `pending`
 * would also split the card in half, because `deriveLedgerCycles` in
 * `modules/finance/queries.ts` counts card rows regardless of status while the
 * debt it is capped against comes from the status-filtered account balance.
 */
export function statusFor(
  providerStatus: string | null | undefined,
  accountKind: NormalizedAccountKind,
): "posted" | "pending" {
  if (providerStatus?.toUpperCase() !== "PENDING") return "posted";
  return accountKind === "credit" ? "posted" : "pending";
}

function installmentOf(
  transaction: PluggyTransaction,
  exponent: number,
): NormalizedInstallment | null {
  const metadata = transaction.creditCardMetadata;
  const total = metadata?.totalInstallments ?? null;
  const number = metadata?.installmentNumber ?? null;
  if (!total || !number || total <= 1 || number < 1 || number > total) return null;
  return {
    number,
    total,
    totalAmountMinor: optionalAmountToMinor(metadata?.totalAmount, exponent),
    // The date as the issuer wrote it, not shifted to Brazil's clock: issuers
    // stamp parcel 1 with the purchase time and the others with midnight UTC,
    // so converting moved the later parcels to the day before and split one
    // purchase in two.
    purchaseDate: /^\d{4}-\d{2}-\d{2}/.test(metadata?.purchaseDate ?? "")
      ? metadata!.purchaseDate!.slice(0, 10)
      : null,
  };
}

/**
 * Resolve a Pluggy transaction into a ledger fact.
 *
 * The sign convention differs by account kind and getting it backwards would
 * invert every card expense: on a BANK account a positive amount is money in,
 * while on a CREDIT account a positive amount is a purchase that *adds* to the
 * bill and a negative amount is the cardholder paying it off.
 */
export function normalizeTransaction(
  transaction: PluggyTransaction,
  accountKind: NormalizedAccountKind,
  context: NormalizeContext,
  /** The account's currency; defaults to the context's. */
  accountCurrencyCode: string = context.defaultCurrencyCode,
): NormalizedTransactionResult {
  // A charge in another currency is booked at what the account paid for it:
  // `amount` is in the original currency (USD 47.88) and `amountInAccountCurrency`
  // in the account's (BRL 258.03). Booking the first in a BRL ledger understated
  // the charge five times over.
  const foreign =
    transaction.amountInAccountCurrency !== null &&
    transaction.amountInAccountCurrency !== undefined &&
    (transaction.currencyCode ?? accountCurrencyCode).toUpperCase() !== accountCurrencyCode.toUpperCase();
  const currencyCode = foreign
    ? accountCurrencyCode.toUpperCase()
    : (transaction.currencyCode ?? context.defaultCurrencyCode).toUpperCase();
  const exponent = context.minorUnitExponent(currencyCode);
  const signedMinor = amountToMinor(
    foreign ? transaction.amountInAccountCurrency! : transaction.amount,
    exponent,
  );

  const date = brazilianCalendarDay(transaction.date, context.utcOffsetMinutes);

  if (signedMinor === 0) {
    return {
      kind: "skipped",
      externalId: transaction.id,
      reason: "zero_amount",
      date,
      amountMinor: 0,
    };
  }

  // On a card, a negative amount is the statement settlement. It is a cash-flow
  // event on the paying account, not an expense of its own (PRD R4), and the
  // bank side of the pair is ingested instead.
  if (accountKind === "credit" && signedMinor < 0) {
    return {
      kind: "skipped",
      externalId: transaction.id,
      reason: "card_payment_leg",
      date,
      amountMinor: Math.abs(signedMinor),
      description:
        transaction.description?.trim() || transaction.descriptionRaw?.trim() || null,
      billExternalId: transaction.creditCardMetadata?.billId ?? null,
    };
  }

  const ledgerMinor = accountKind === "credit" ? -signedMinor : signedMinor;
  const description =
    transaction.description?.trim() || transaction.descriptionRaw?.trim() || "Untitled transaction";

  return {
    kind: "transaction",
    externalId: transaction.id,
    type: ledgerMinor > 0 ? "income" : "expense",
    status: statusFor(transaction.status, accountKind),
    date,
    amountMinor: ledgerMinor,
    currencyCode,
    description,
    rawDescription: transaction.descriptionRaw?.trim() || null,
    merchant: transaction.merchantName?.trim() || null,
    providerCategory: transaction.category ?? null,
    billExternalId: transaction.creditCardMetadata?.billId ?? null,
    billForecastMonth: /^\d{4}-\d{2}$/.test(transaction.creditCardMetadata?.billForecastDate ?? "")
      ? transaction.creditCardMetadata!.billForecastDate!
      : null,
    installment: installmentOf(transaction, exponent),
    // The description is only half the evidence. A bill paid by Pix or boleto
    // names the issuer and never the word fatura, so the phrase list cannot see
    // it; the provider's category can, and it is right here in the same payload.
    cardPaymentCandidate:
      accountKind === "bank" &&
      ledgerMinor < 0 &&
      (looksLikeCardBillPayment(description) ||
        isCardPaymentCategory(transaction.category ?? null)),
  };
}

/* -------------------------------------------------------------------------- */
/* Bills                                                                      */
/* -------------------------------------------------------------------------- */

export interface NormalizedBill {
  externalId: string;
  /**
   * Deliberately absent: the statement month.
   *
   * A cycle is keyed by `nominalCycleFor(closingDate, closingDay, dueDay)` in
   * `@horizon/forecast`, which is what `registerCardPurchase` and
   * `deriveLedgerCycles` already use. Deriving it here from the due date would
   * produce a second, parallel cycle for the same month and count the bill
   * twice (PRD R3). The adapter computes it with that shared function.
   */
  closedAt: string | null;
  dueAt: string;
  totalMinor: number;
  minimumPaymentMinor: number | null;
  paidAt: string | null;
  isPaid: boolean;
  /**
   * Payments the issuer lists on this bill — those made during its period,
   * which is the *previous* bill being paid. Whether this bill was paid is
   * read from the payments the bills after it list (`billsPaid`).
   */
  payments: { date: string; amountMinor: number }[];
}

/** What is known about a bill being paid. */
export type BillPayment = "paid" | "unpaid" | "unknown";

function shiftDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Whether each bill was paid, by external id.
 *
 * Pluggy lists, on each bill, the payments made while it was open — so the
 * payment of bill N shows up on bill N+1 — and some issuers only show the
 * payment as a credit on the card. Both are pooled (`extraPayments` takes the
 * card's credits: payments, and points or refunds the issuer applies to the
 * bill) and a bill is paid when they cover its total, or it owed nothing. Reading a bill's own payments instead marked a bill paid the day
 * it closed (by the previous payment) and every paid bill as unpaid.
 *
 * A bill older than any payment on record is `unknown`, not unpaid: the
 * history does not reach back far enough to say, and calling it overdue
 * would claim an arrears nobody has evidence of.
 */
export function billsPaid(
  bills: readonly NormalizedBill[],
  extraPayments: readonly { date: string; amountMinor: number }[] = [],
): Map<string, BillPayment> {
  const ordered = [...bills].sort((left, right) => left.dueAt.localeCompare(right.dueAt));
  const seen = new Set<string>();
  const payments: { date: string; amountMinor: number }[] = [];
  for (const payment of [...ordered.flatMap((bill) => bill.payments), ...extraPayments]) {
    const key = `${payment.date}:${payment.amountMinor}`;
    if (seen.has(key)) continue;
    seen.add(key);
    payments.push(payment);
  }
  payments.sort((left, right) => left.date.localeCompare(right.date));
  const earliest = payments[0]?.date ?? null;
  const used = new Set<number>();

  // A payment counts toward a bill from the day after the previous bill fell
  // due (an early payment before the closing is still this bill's) until the
  // next bill closes (a late one too). Windows overlap, so payments are spent
  // in order and never counted twice.
  const result = new Map<string, BillPayment>();
  ordered.forEach((bill, index) => {
    if (bill.totalMinor <= 0) {
      result.set(bill.externalId, "paid");
      return;
    }
    const previous = ordered[index - 1];
    const next = ordered[index + 1];
    const from = previous ? shiftDays(previous.dueAt, 1) : (bill.closedAt ?? shiftDays(bill.dueAt, -10));
    const until = next ? (next.closedAt ?? next.dueAt) : null;
    let covered = 0;
    payments.forEach((payment, position) => {
      if (covered >= bill.totalMinor || used.has(position)) return;
      if (payment.date < from || (until !== null && payment.date >= until)) return;
      used.add(position);
      covered += payment.amountMinor;
    });
    if (covered >= bill.totalMinor) result.set(bill.externalId, "paid");
    else if (earliest === null || from < earliest) result.set(bill.externalId, "unknown");
    else result.set(bill.externalId, "unpaid");
  });
  return result;
}

export function normalizeBill(bill: PluggyBill, context: NormalizeContext): NormalizedBill {
  const currencyCode = (bill.totalAmountCurrencyCode ?? context.defaultCurrencyCode).toUpperCase();
  const exponent = context.minorUnitExponent(currencyCode);
  const dueAt = brazilianCalendarDay(bill.dueDate, context.utcOffsetMinutes);
  const closedAt = bill.billClosingDate
    ? brazilianCalendarDay(bill.billClosingDate, context.utcOffsetMinutes)
    : null;
  const totalMinor = amountToMinor(bill.totalAmount, exponent);
  // A bill's `payments` lists what was paid during its period, which includes
  // the payment of the *previous* statement: Santander's December bill carried
  // November's payment and was taken as settled the day it closed, so its
  // R$ 682 vanished from the forecast. Only money paid once this bill closed
  // can settle it, and only when it covers the total.
  const payments = bill.payments.filter((payment) => {
    if (!closedAt || !payment.paymentDate) return true;
    return brazilianCalendarDay(payment.paymentDate, context.utcOffsetMinutes) >= closedAt;
  });
  const paidMinor = payments.reduce(
    (sum, payment) => sum + (payment.amount === null ? 0 : amountToMinor(Math.abs(payment.amount), exponent)),
    0,
  );
  // A payment without an amount can't be weighed; trust it, as before.
  const amountUnknown = payments.some((payment) => payment.amount === null);
  const isPaid = payments.length > 0 && (amountUnknown || paidMinor >= totalMinor);
  const lastPaymentDate = payments
    .map((payment) => payment.paymentDate)
    .filter((date): date is string => Boolean(date))
    .map((date) => brazilianCalendarDay(date, context.utcOffsetMinutes))
    .sort()
    .at(-1);

  return {
    externalId: bill.id,
    closedAt,
    dueAt,
    totalMinor,
    minimumPaymentMinor: optionalAmountToMinor(bill.minimumPaymentAmount, exponent),
    paidAt: isPaid ? (lastPaymentDate ?? null) : null,
    isPaid,
    payments: bill.payments
      .filter((payment) => payment.paymentDate && payment.amount !== null)
      .map((payment) => ({
        date: brazilianCalendarDay(payment.paymentDate!, context.utcOffsetMinutes),
        amountMinor: amountToMinor(Math.abs(payment.amount!), exponent),
      })),
  };
}
