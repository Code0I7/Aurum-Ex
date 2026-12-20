import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { PillSelector } from "@/components/layout/PillSelector";
import { YearSelector } from "@/components/layout/YearSelector";
import { Dialog } from "@/components/ui/Dialog";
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
import { useChangePlanYear, useDeletePlan, usePlanOverview, usePlans, usePlanYears } from "@/hooks/usePlans";
import { useTranslation } from "@/lib/i18n";
import { describeRecurrence } from "@/lib/recurrence";
import { useSessionState } from "@/hooks/useSessionState";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { displayDate } from "@/lib/dateField";
import { formatCurrency, getMonthLabels } from "@/lib/format";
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

export function PlanningPage() {
  const { t, language } = useTranslation();
  const current = new Date().getFullYear();
  const [selected, setYear] = useSessionState("aurum:planning-year", current);
  const changeYear = useChangePlanYear();
  const [cell, setCell] = useState<{ categoryId: number | null; month: number } | null>(null);
  const [tab, setTab] = useSessionState("aurum:planning-tab", "overview");
  const [quarter, setQuarter] = useSessionState("aurum:planning-quarter", Math.floor(new Date().getMonth() / 3) + 1);
  const { data: years, isSuccess: loaded, isError: yearsError } = usePlanYears();
  const { data: categories } = useCategories();
  const byId = new Map(categories?.map(c => [c.id, c]));
  const { data: plans, isError: plansError } = usePlans();
  const deletePlan = useDeletePlan();
  const protectedYears = new Set([current, ...(years?.transactions ?? [])]);
  const visibility = years?.visibility ?? {};
  const availableYears = [...new Set([
    ...protectedYears, current + 1, ...Object.keys(visibility).map(Number), ...(years?.work ?? []),
    ...(plans ?? []).flatMap(p => p.periods.flatMap(period =>
      [period.valid_from, period.valid_to].filter(Boolean).map(d => Number(d?.slice(0, 4)))
    )),
  ])].filter(y => y >= 1970 && y <= 2200 && (protectedYears.has(y) || visibility[y] !== false));
  const year = availableYears.includes(selected) ? selected : current;
  const { data: overview, isLoading, isError } = usePlanOverview(year);

  function addYear(value: number) {
    if (availableYears.includes(value)) setYear(value);
    else changeYear.mutate({ year: value, visible: true }, { onSuccess: () => setYear(value) });
  }

  function removeYear(value: number) {
    if (!loaded || protectedYears.has(value)) return;
    changeYear.mutate({ year: value, visible: false }, {
      onSuccess: () => { if (selected === value) setYear(current); },
    });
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

  function categoryPath(id: number | null) {
    const names = [];
    let category = byId.get(id ?? -1);
    while (category && names.length <= byId.size) {
      names.unshift(translateCategoryName(category.name));
      category = byId.get(category.parent_id ?? -1);
    }
    return names.join(" · ") || t("planning.noCategory");
  }

  function renderPlans(items: Plan[], month?: number) {
    const prefix = month ? `${year}-${String(month).padStart(2, "0")}-` : null;
    return (
      <ul className="divide-y divide-gridline">
        {items.map((plan) => {
          const periods = periodsOfYear(plan, year).filter(p => !prefix ||
            (p.valid_from.slice(0, 8) <= prefix && (!p.valid_to || p.valid_to.slice(0, 8) >= prefix)));
          const period = periods.at(-1);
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
                  {categoryPath(plan.category_id)}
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
                {formatCurrency(period?.amount ?? "0")}
                <span className="text-xs text-text-muted">
                  {plan.workdays_only ? " · " + t("budget.workday") : plan.kind === "day" ? t("planning.perDay")
                    : plan.kind === "month" && plan.repeat_every === 1 && !plan.month_day_mode ? t("planning.perMonth") : null}
                </span>
                {periods.length > 1 && (
                  <span className="block text-xs font-normal text-text-muted">
                    {t("planning.periodCount", { count: periods.length })}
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
    );
  }

  function groupedPlans(items: Plan[]) {
    const groups = new Map<number | null, Plan[]>();
    for (const plan of items) {
      const group = groups.get(plan.category_id);
      if (group) group.push(plan);
      else groups.set(plan.category_id, [plan]);
    }
    return [...groups].map(([id, entries]) => entries.length === 1 ? (
      <div key={id ?? "none"}>{renderPlans(entries)}</div>
    ) : (
      <details key={id ?? "none"} className="py-2">
        <summary className="cursor-pointer text-sm font-medium [overflow-wrap:anywhere]">
          {categoryPath(id)} · {entries.length}
        </summary>
        <div className="pl-2 sm:pl-5">{renderPlans(entries)}</div>
      </details>
    ));
  }

  const activeCell = cell && overview?.rows.find(row => row.category_id === cell.categoryId)
    ?.months.find(item => item.month === cell.month);
  const cellPlans = plansThisYear.filter(plan => activeCell?.plan_ids.includes(plan.id));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillSelector value={tab} onChange={setTab} options={[
          { value: "overview", label: t("nav.planning") },
          { value: "plans", label: t("planning.plansTitle") },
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
      {(yearsError || changeYear.isError) && <p role="alert" className="text-danger">{t("planning.yearError")}</p>}
      {tab === "time" ? <WorkDaysCard year={year} /> : (
        <>
          <PageActions>
            <Button onClick={openCreate} aria-label={t("common.add")} className="px-2.5 sm:px-3.5">
              <Plus size={16} /><span className="hidden sm:inline">{t("common.add")}</span>
            </Button>
          </PageActions>
          {tab === "overview" ? <>
            {isError ? <p role="alert">{t("planning.loadError")}</p> : isLoading || !overview ? (
              <p className="py-10 text-center text-sm text-text-muted">{t("common.loading")}</p>
            ) : overview.rows.length === 0 ? (
              <p className="py-10 text-center text-sm text-text-muted">{t("planning.empty")}</p>
            ) : (
              <PlanTable overview={overview} quarter={quarter}
                onCell={(row, month) => setCell({ categoryId: row.category_id, month })} />
            )}

            {/* Годовое наблюдение за отдельными категориями остаётся под сводкой. */}
            <WatchlistCard year={year} />
          </> : (
            <Card>
              <CardHeader>
                <CardTitle>{t("planning.plansTitle")}</CardTitle>
              </CardHeader>
              <CardContent>
                {plansError ? <p role="alert">{t("planning.loadError")}</p> : !plans ? t("common.loading") : plansThisYear.length === 0 ? (
                  <p className="py-6 text-center text-sm text-text-muted">{t("planning.noPlansThisYear", { year })}</p>
                ) : (
                  <div className="space-y-3">
                    {(["income", "expense"] as const).map(kind => {
                      const items = plansThisYear.filter(plan =>
                        (byId.get(plan.category_id ?? -1)?.kind === "income" ? "income" : "expense") === kind
                      ).sort((a, b) => categoryPath(a.category_id).localeCompare(categoryPath(b.category_id), language));
                      return items.length > 0 && (
                        <details key={kind} open>
                          <summary className="cursor-pointer rounded-xl bg-surface-2 px-3 py-2 text-sm font-medium">
                            {t(kind === "income" ? "planning.incomeTotal" : "planning.expenseTotal")} · {items.length}
                          </summary>
                          <div className="divide-y divide-gridline">{groupedPlans(items)}</div>
                        </details>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {cell && !formOpen && (
        <Dialog open onClose={() => setCell(null)}
          title={`${categoryPath(cell.categoryId)} · ${getMonthLabels(language)[cell.month - 1]} ${year}`}>
          {plansError ? <p role="alert">{t("planning.loadError")}</p> : !plans ? t("common.loading") : cellPlans.length > 0 ? renderPlans(cellPlans, cell.month) : (
            <p className="text-sm text-text-muted">{t("planning.emptyMonth")}</p>
          )}
          <Button className="mt-4" onClick={openCreate}><Plus size={16} />{t("planning.newPlan")}</Button>
        </Dialog>
      )}
      <PlanFormModal cell={cell} year={year} quarter={quarter} open={formOpen} onClose={() => setFormOpen(false)} plan={editingPlan} />
    </div>
  );
}
