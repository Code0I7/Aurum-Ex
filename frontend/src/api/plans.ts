import { api } from "@/api/client";
import type { HourlyRates } from "@/lib/hours";
import type { Plan, PlanInput, PlanOverview, Watchlist, WorkPeriod, WorkPeriodInput } from "@/types";

interface PlanYears {
  transactions: number[];
  work: number[];
  visibility: Record<number, boolean>;
}

export function changePlanYear({ year, visible }: { year: number; visible: boolean }) {
  return api.patch<PlanYears>("/plans/years", { [year]: visible });
}

export async function fetchPlanYears() {
  // Переносим старые настройки один раз, не затирая выбор с другого устройства.
  const legacy: Record<number, boolean> = {};
  const keys = ["aurum:planning-extra-years", "aurum:planning-hidden-years"];
  try {
    for (const key of keys) {
      const values = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(values)) for (const value of values) {
        if (Number.isInteger(value) && value >= 1970 && value <= 2200) legacy[value] = key === keys[0];
      }
    }
  } catch { /* Хранилище браузера может быть недоступно. */ }
  if (!Object.keys(legacy).length) return api.get<PlanYears>("/plans/years");
  const years = await api.patch<PlanYears>("/plans/years?initial=true", legacy);
  try { keys.forEach(key => localStorage.removeItem(key)); } catch { /* Повторный перенос безопасен. */ }
  return years;
}

export function fetchPlans() {
  return api.get<Plan[]>("/plans");
}

export function fetchPlanOverview(year: number) {
  return api.get<PlanOverview>(`/plans/overview?year=${year}`);
}

// Список наблюдения. Отдельный запрос, а не часть таблицы года: его
// строки живут по другим правилам — по всей ветке и без плана.
export function fetchWatchlist(year: number) {
  return api.get<Watchlist>(`/plans/watchlist?year=${year}`);
}

export function createPlan(input: PlanInput) {
  return api.post<Plan>("/plans", input);
}

export function updatePlan(id: number, input: Partial<PlanInput>) {
  return api.patch<Plan>(`/plans/${id}`, input);
}

export function deletePlan(id: number) {
  return api.delete<void>(`/plans/${id}`);
}

export function fetchWorkPeriods(year: number) {
  return api.get<WorkPeriod[]>(`/work-periods?year=${year}`);
}

// PUT: у месяца либо есть отработанное время, либо нет — второй записи за
// тот же месяц не бывает.
export function saveWorkPeriod(input: WorkPeriodInput) {
  return api.put<WorkPeriod>("/work-periods", input);
}

// Ставка за час по месяцам. Помесячно, а не одной цифрой: за четыре года
// заработок меняется втрое, и покупка 2022 года по сегодняшней ставке
// выглядела бы втрое дешевле, чем была.
export function fetchHourlyRates() {
  return api.get<HourlyRates>("/work-periods/hourly-rates");
}
