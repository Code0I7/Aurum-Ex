import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { PillSelector } from "@/components/layout/PillSelector";
import { YearSelector } from "@/components/layout/YearSelector";
import { useLocalStorageState } from "@/hooks/useLocalStorageState";
import { useCategories } from "@/hooks/useCategories";
import { getCategoryIcon } from "@/lib/icons";
import { translateCategoryName } from "@/lib/categoryLabels";
import { PageActions } from "@/components/layout/PageActions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { PlanTable } from "@/components/planning/PlanTable";
import { PlanFormModal } from "@/components/planning/PlanFormModal";
import { WorkDaysCard } from "@/components/planning/WorkDaysCard";
import { WatchlistCard } from "@/components/planning/WatchlistCard";
import { useDeletePlan, usePlanOverview, usePlans, usePlanYears } from "@/hooks/usePlans";
import { useTranslation } from "@/lib/i18n";
import { describeRecurrence } from "@/lib/recurrence";
import { useSessionState } from "@/hooks/useSessionState";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { displayDate } from "@/lib/dateField";
import { formatCurrency } from "@/lib/format";
import type { Plan } from "@/types";

/**
 * Планирование — год целиком.
 *
 * Отличается от бюджета, и обе вкладки существуют. Бюджет отвечает на
 * вопрос «не перебрал ли я прямо сейчас», планирование — «каким получится
 * год». Свести их значило бы заставить выбирать между предупреждением и
 * прогнозом.
 */
/** Отрезки плана, задевающие этот год. */
function periodsOfYear(plan: Plan, year: number) {
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  return plan.periods.filter(
    (period) => period.valid_from <= yearEnd && (period.valid_to === null || period.valid_to >= yearStart)
  );
}

function periodsInYear(plan: Plan, year: number): number {
  return periodsOfYear(plan, year).length;
}

/** Сумма, которой план описывается в этом году: последняя из
 *  действующих. Если их несколько, рядом стоит счётчик — одно число
 *  вместо двух иначе выглядело бы как весь план. */
function currentAmount(plan: Plan, year: number): string {
  const periods = periodsOfYear(plan, year);
  return periods.length > 0 ? periods[periods.length - 1].amount : "0";
}

export function PlanningPage() {
  const { t, language } = useTranslation();
  const current = new Date().getFullYear();
  const [selected, setYear] = useSessionState("aurum:planning-year", current);
  const [extra, setExtra] = useLocalStorageState<number[]>("aurum:planning-extra-years", []);
  const [hidden, setHidden] = useLocalStorageState<number[]>("aurum:planning-hidden-years", []);
  const [tab, setTab] = useSessionState("aurum:planning-tab", "overview");
  const [quarter, setQuarter] = useSessionState("aurum:planning-quarter", Math.floor(new Date().getMonth() / 3) + 1);
  const { data: years, isSuccess: loaded } = usePlanYears();
  const { data: categories } = useCategories();
  const byId = new Map(categories?.map(c => [c.id, c]));
  const { data: plans } = usePlans();
  const deletePlan = useDeletePlan();
  const protectedYears = new Set([current, ...(years?.transactions ?? [])]);
  const availableYears = [...new Set([
    ...protectedYears, current + 1, ...extra, ...(years?.work ?? []),
    ...(plans ?? []).flatMap(p => p.periods.flatMap(period =>
      [period.valid_from, period.valid_to].filter(Boolean).map(d => Number(d?.slice(0, 4)))
    )),
  ])].filter(y => y >= 1970 && y <= 2200 && (protectedYears.has(y) || !hidden.includes(y)));
  const year = availableYears.includes(selected) ? selected : current;
  const { data: overview, isLoading, isError } = usePlanOverview(year);

  function addYear(value: number) {
    setHidden(hidden.filter(y => y !== value));
    if (!availableYears.includes(value) && !extra.includes(value)) setExtra([...extra, value]);
    setYear(value);
  }

  function removeYear(value: number) {
    if (!loaded || protectedYears.has(value)) return;
    if (selected === value) setYear(current);
    setExtra(extra.filter(y => y !== value));
    setHidden([...hidden, value]);
  }

  const confirm = useConfirm();

  // Только планы, действующие в выбранном году. Плана «связь 700 ₽»
  // хватает на годы, но за пять лет список копится из всего, что когда-то
  // было: отменённые тарифы, разовые покупки позапрошлого года, всё разом.
  // Таблица над списком показывает один год — список под ней обязан
  // показывать его же.
  //
  // Период считается пересекающимся, если он захватывает хотя бы один день
  // года: план с 01.11.2025 по 30.03.2026 виден и в 2025-м, и в 2026-м.
  const plansThisYear = useMemo(() => {
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    // План виден в году, если в него попадает хотя бы один его отрезок:
    // суммы теперь лежат списком, и «когда действует план» — это «когда
    // действует любая из его сумм».
    return (plans ?? []).filter((plan) =>
      plan.periods.some(
        (period) =>
          period.valid_from <= yearEnd && (period.valid_to === null || period.valid_to >= yearStart)
      )
    );
  }, [plans, year]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);

  function openCreate() {
    setEditingPlan(null);
    setFormOpen(true);
  }

  function openEdit(plan: Plan) {
    setEditingPlan(plan);
    setFormOpen(true);
  }

  async function handleDelete(plan: Plan) {
    const ok = await confirm({
      message: t("planning.confirmDelete"),
      confirmLabel: t("common.delete"),
      tone: "danger",
    });
    if (ok) deletePlan.mutate(plan.id);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillSelector value={tab} onChange={setTab} options={[
          { value: "overview", label: t("nav.planning") },
          { value: "time", label: t("planning.workTitle") },
        ]} />
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          {tab === "overview" && (
            <PillSelector value={quarter} onChange={setQuarter} options={[
              ...[1, 2, 3, 4].map(number => ({ value: number, label: t("planning.quarter", { number }) })),
              { value: 0, label: t("planning.fullYear") },
            ]} />
          )}
          <YearSelector years={availableYears} year={year} onChange={setYear}
            onAdd={addYear} onRemove={removeYear} canRemove={y => loaded && !protectedYears.has(y)} />
        </div>
      </div>
      {tab === "time" ? <WorkDaysCard year={year} /> : (
        <>
          <PageActions>
            <Button onClick={openCreate} aria-label={t("common.add")} className="px-2.5 sm:px-3.5">
              <Plus size={16} /><span className="hidden sm:inline">{t("common.add")}</span>
            </Button>
          </PageActions>
          {isError ? <p role="alert">{t("planning.loadError")}</p> : isLoading || !overview ? (
            <p className="py-10 text-center text-sm text-text-muted">{t("common.loading")}</p>
          ) : overview.rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-text-muted">{t("planning.empty")}</p>
          ) : (
            <PlanTable overview={overview} quarter={quarter} />
          )}

          {/* Годовое наблюдение за отдельными категориями остаётся под сводкой. */}
          <WatchlistCard year={year} />
          <Card>
            <CardHeader>
              <CardTitle>{t("planning.plansTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              {plansThisYear.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-muted">{t("planning.noPlansThisYear", { year })}</p>
              ) : (
                <ul className="divide-y divide-gridline">
                  {plansThisYear.map((plan) => {
                    const period = periodsOfYear(plan, year).at(-1);
                    const category = byId.get(plan.category_id ?? -1);
                    const Icon = getCategoryIcon(category?.icon ?? null);
                    const color = category?.color ?? "var(--series-1)";
                    return (
                      <li key={plan.id} className={`flex flex-wrap items-center gap-2 py-2 ${plan.is_active ? "" : "opacity-60"}`}>
                        <span className="grid size-8 shrink-0 place-items-center rounded-full"
                          style={{ color, backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)` }}>
                          <Icon size={16} />
                        </span>
                        <span className="min-w-0 flex-1 basis-36">
                          <span className="block truncate text-sm font-medium">
                            {plan.category_name ? translateCategoryName(plan.category_name) : t("planning.noCategory")}
                          </span>
                          {/* Расписание словами — тем же предложением, что
                              стоит под формой: «каждые 2 недели по
                              понедельникам». Раньше здесь было одно слово из
                              трёх возможных, и после первого же «раз в
                              квартал» оно перестало бы что-либо значить. */}
                          <span className="block text-xs text-text-muted [overflow-wrap:anywhere]">
                            {describeRecurrence(plan, language)}
                            {period && ` · ${displayDate(period.valid_from)}`}
                            {period?.valid_to && ` - ${displayDate(period.valid_to)}`}
                            {plan.note && ` · ${plan.note}`}
                          </span>
                        </span>
                        {/* Сумма отрезка, действующего в выбранном году. Их
                            может быть несколько — тогда рядом стоит счётчик: без
                            него строка показывала бы одно число там, где план на
                            год состоит из двух. */}
                        <span className="ml-auto min-w-0 text-right text-sm font-medium tabular-nums [overflow-wrap:anywhere]">
                          {formatCurrency(currentAmount(plan, year))}
                          <span className="text-xs text-text-muted">
                            {plan.workdays_only ? " · " + t("budget.workday") : plan.kind === "day" ? t("planning.perDay")
                              : plan.kind === "month" && plan.repeat_every === 1 && !plan.month_day_mode ? t("planning.perMonth") : null}
                          </span>
                          {periodsInYear(plan, year) > 1 && (
                            <span className="block text-xs font-normal text-text-muted">
                              {t("planning.periodCount", { count: periodsInYear(plan, year) })}
                            </span>
                          )}
                        </span>
                        <span className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            aria-label={t("common.edit")}
                            onClick={() => openEdit(plan)}
                            className="rounded-md p-1.5 text-text-muted hover:bg-surface-2 hover:text-text-primary"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            aria-label={t("common.delete")}
                            onClick={() => handleDelete(plan)}
                            className="rounded-md p-1.5 text-text-muted hover:bg-surface-2 hover:text-danger"
                          >
                            <Trash2 size={15} />
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <PlanFormModal year={year} quarter={quarter} open={formOpen} onClose={() => setFormOpen(false)} plan={editingPlan} />
    </div>
  );
}
