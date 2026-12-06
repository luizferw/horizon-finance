import { describe, expect, it } from "vitest";
import {
  formatMoney,
  majorToMinor,
  minorToMajor,
  minorUnitExponent,
} from "./money";

describe("formatMoney", () => {
  it("drops decimals for whole amounts", () => {
    expect(formatMoney(120000, "USD", { locale: "en-US" })).toBe("$1,200");
  });
  it("can force a sign", () => {
    expect(formatMoney(50000, "USD", { locale: "en-US", signDisplay: "always" })).toBe("+$500");
    expect(formatMoney(-50000, "USD", { locale: "en-US" })).toBe("-$500");
  });

  it("defaults to a neutral en-US locale when none is given", () => {
    expect(formatMoney(12345678, "USD")).toBe("$123,456.78");
  });

  it("respects the user's locale for currency formatting (pt-BR)", () => {
    // Symbol after a non-breaking space, comma decimal separator, dot grouping.
    expect(formatMoney(750000, "BRL", { locale: "pt-BR", compactDecimals: false })).toBe(
      "R$ 7.500,00",
    );
  });
});

describe("major/minor conversion", () => {
  it("round-trips", () => {
    expect(majorToMinor(minorToMajor(123456, "BRL"), "BRL")).toBe(123456);
  });
  it("rounds half-up at the minor unit", () => {
    expect(majorToMinor(10.005, "BRL")).toBe(1001);
  });
});

describe("minorUnitExponent", () => {
  it("handles zero-decimal currencies", () => {
    expect(minorToMajor(1500, "JPY")).toBe(1500);
  });

  it("knows BRL is a two-decimal currency", () => {
    // BRL used to reach the correct answer through the default. Pinning it here
    // means a change to that default cannot silently move every Brazilian
    // amount by a factor of ten.
    expect(minorUnitExponent("BRL")).toBe(2);
    expect(minorUnitExponent("brl")).toBe(2);
    expect(majorToMinor(10000.76, "BRL")).toBe(1000076);
  });

  it("still varies by currency", () => {
    expect(minorUnitExponent("JPY")).toBe(0);
    expect(minorUnitExponent("KWD")).toBe(3);
    expect(minorUnitExponent("ZZZ")).toBe(2);
  });
});
