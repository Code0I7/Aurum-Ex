import { expect, it } from "vitest";
import { detectBrand, detectScheme } from "./cardBrands";

it("matches local names without treating arbitrary bank names as T-Bank", () => {
  expect(detectBrand("Карта ВТБ")?.id).toBe("vtb");
  expect(detectBrand("Sber")?.id).toBe("sber");
  expect(detectBrand("First Bank")).toBeUndefined();
  expect(detectBrand("Т-Банк")?.id).toBe("tbank");
});

it("prefers known prefixes and falls back to the name", () => {
  expect(detectBrand("Сбер", "521324")?.id).toBe("tbank");
  expect(detectBrand("", "41542800")?.id).toBe("alfa");
  expect(detectBrand("ВТБ", "000000")?.id).toBe("vtb");
});

it.each([
  ["220000", "mir"], ["22049999", "mir"], ["220500", null],
  ["222099", null], ["222100", "mastercard"], ["272099", "mastercard"], ["272100", null],
  ["521324", "mastercard"], ["42722900", "visa"], ["623123", "unionpay"],
  ["352800", "jcb"], ["370000", "amex"], ["601100", "discover"],
  ["622126", null], ["000000", null], ["42722", null], ["4272291", null], ["427229000", null],
])("detects the scheme for %s", (bin, expected) => {
  expect(detectScheme(bin!)).toBe(expected);
});
