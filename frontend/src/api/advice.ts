import { api } from "@/api/client";
import type { AdviceResponse } from "@/types";

export function fetchAdvice(year: number, month: number) {
  return api.get<AdviceResponse>(`/advice?year=${year}&month=${month}`);
}
