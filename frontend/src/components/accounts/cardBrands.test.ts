import { expect, it } from "vitest";
import { detectBrand } from "./cardBrands";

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
