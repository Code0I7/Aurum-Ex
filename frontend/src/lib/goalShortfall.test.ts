import { beforeEach, describe, expect, it } from "vitest";
import { formatGoalShortfall } from "@/lib/goalShortfall";
import { setLanguage, setShowCents } from "@/lib/i18n";

describe("formatGoalShortfall", () => {
  beforeEach(() => {
    setLanguage("en");
    setShowCents(true);
  });

  it.each([
    ["100.00", "80.00"],
    ["100.00", "100.00"],
    ["-50.00", "0.00"],
  ])("не предупреждает при остатке %s и резерве %s", (balance, reserved) => {
    expect(formatGoalShortfall({ balance, reserved, currency: "USD" })).toBeNull();
  });

  it.each([
    ["80.20", "100.30", "€20.10"],
    ["0", "10.00", "€10.00"],
    ["-5.00", "10.00", "€15.00"],
  ])("показывает разницу в валюте счёта при остатке %s и резерве %s", (balance, reserved, expected) => {
    expect(formatGoalShortfall({ balance, reserved, currency: "EUR" })).toBe(expected);
  });

  it("не округляет нехватку одной копейки до нуля", () => {
    setLanguage("ru");
    setShowCents(false);
    const amount = formatGoalShortfall({ balance: "99.99", reserved: "100", currency: "RUB" });
    expect(amount).toMatch(/^0,01\s₽$/);
  });
});
