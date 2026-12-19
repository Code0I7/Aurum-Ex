import { expect, it } from "vitest";
import { flowBars } from "@/lib/flowBars";

it.each([
  ["-60", "100", 40],
  ["60", "100", 160],
  ["-100", "100", 0],
])("отделяет поступления по долгам от расхода %s", (expense, settlement_inflow, gross) => {
  expect(flowBars({ expense, settlement_inflow })).toEqual({ expense: gross, settlementInflow: 100 });
});
