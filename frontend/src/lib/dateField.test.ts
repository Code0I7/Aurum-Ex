import { expect, it } from "vitest";
import { displayDate, maskDateInput, parseDateInput } from "./dateField";

it("keeps the day first regardless of the system locale and timezone", () => {
  for (const iso of ["2026-12-19", "2024-02-29", "2026-03-04", ""]) {
    expect(parseDateInput(displayDate(iso))).toBe(iso);
  }
  expect(displayDate("2026-12-19")).toBe("19.12.2026");
});

it("accepts digit input and pasted dates", () => {
  let text = "";
  for (const digit of "19122026") text = maskDateInput(text + digit);
  expect(text).toBe("19.12.2026");
  expect(maskDateInput("2026-12-19")).toBe(text);
  expect(maskDateInput("19/12/2026")).toBe(text);
});

it("rejects incomplete or impossible dates", () => {
  for (const text of ["31.04.2026", "29.02.2025", "00.12.2026", "01.13.2026", "12.03.20"]) {
    expect(parseDateInput(text)).toBeNull();
  }
});
