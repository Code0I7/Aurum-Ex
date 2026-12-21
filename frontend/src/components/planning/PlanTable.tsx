import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronDown, PiggyBank } from "lucide-react";
import { useCategories } from "@/hooks/useCategories";
import { getCategoryIcon } from "@/lib/icons";
import { Card } from "@/components/ui/Card";
import { getShowCents, useTranslation } from "@/lib/i18n";
import { formatCurrency, formatSignedCurrency, getIntlLocale, getMonthLabels } from "@/lib/format";
import { translateCategoryName } from "@/lib/categoryLabels";
import type { PlanMonthCell, PlanOverview, PlanRow } from "@/types";
import { cn } from "@/lib/utils";
import "./PlanTable.css";

type Values = { planned: number; actual: number; deviation: number };

function amounts(cells: PlanMonthCell[]): Values {
  const cents = (field: "actual" | "planned") =>
    cells.reduce((sum, cell) => sum + Math.round(Number(cell[field]) * 100), 0);
  const planned = cents("planned");
  const actual = cents("actual");
  return { planned: planned / 100, actual: actual / 100, deviation: (actual - planned) / 100 };
}

// Плюс в расходах означает перерасход. Свободные средства читаются как доход.
function tone(delta: number, expense: boolean) {
  if (delta === 0) return "text-text-muted";
  return (expense ? delta < 0 : delta > 0) ? "text-success" : "text-danger";
}

export function PlanTable({ overview, quarter, onCell }: { overview: PlanOverview; quarter: number; onCell: (row: PlanRow, month: number) => void }) {
  const { t, language, currency } = useTranslation();
  const { data: categories } = useCategories();
  const byId = new Map(categories?.map(c => [c.id, c]));
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const months = getMonthLabels(language);
  const visible = (cells: PlanMonthCell[]) => cells.filter(c => !quarter || Math.ceil(c.month / 3) === quarter);
  const labels = [t("planning.planned"), t("planning.actual"), t("planning.deviation")];
  const decimals = getShowCents() ? 2 : 0;
  const formatter = new Intl.NumberFormat(getIntlLocale(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const show = (value: number) => value === 0 ? "-" : formatter.format(value);
  // Итоги API рассчитаны до подъёма подкатегорий в родительские строки.
  // Суммирование видимых строк повторно учло бы дочерние расходы.
  const groups = [
    { id: "income", label: t("planning.incomeTotal"), cells: visible(overview.income_totals), Icon: ArrowUpRight },
    { id: "expense", label: t("planning.expenseTotal"), cells: visible(overview.expense_totals), Icon: ArrowDownRight },
    { id: "free", label: t("planning.free"), cells: visible(overview.free_totals), Icon: PiggyBank },
  ];

  function line(group: typeof groups[number], row?: PlanRow) {
    const cells = row ? visible(row.months) : group.cells;
    const expanded = !collapsed.includes(group.id);
    const category = byId.get(row?.category_id ?? -1);
    const Icon = getCategoryIcon(category?.icon ?? null);
    const label = row ? row.category_id === null ? t("planning.noCategory") : translateCategoryName(row.name) : group.label;
    return (
      <tr key={row ? row.category_id ?? row.path : group.id} className={row ? "" : "summary"}>
        <th scope="row" title={row ? row.path.split(" · ").map(translateCategoryName).join(" · ") : label}>
          <div className="flex items-center justify-between gap-3">
            {row || group.id === "free" ? (
              // Отступ только у подписи. Столбцы сумм не сдвигаются вместе с веткой.
              <span className="flex min-w-0 items-center gap-2 [overflow-wrap:anywhere]" style={{ paddingLeft: Math.min(row?.depth ?? 0, 4) * 10 }}>
                {category ? <span className="grid size-7 shrink-0 place-items-center rounded-full"
                  style={{ color: category.color, backgroundColor: `color-mix(in srgb, ${category.color} 14%, transparent)` }}>
                  <Icon size={15} />
                </span> : <span aria-hidden="true" className="size-7 shrink-0" />}
                <span>{label}</span>
              </span>
            ) : (
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left [overflow-wrap:anywhere]" aria-expanded={expanded}
                onClick={() => setCollapsed(keys => expanded ? [...keys, group.id] : keys.filter(k => k !== group.id))}>
                <span className="grid size-7 shrink-0 place-items-center">
                  <ChevronDown size={16} className={expanded ? undefined : "-rotate-90"} />
                </span>
                <span>{label}</span>
              </button>
            )}
            <span className="plan-key"><span>{labels[0]}</span><span>{labels[1]}</span><span>Δ</span></span>
          </div>
        </th>
        {[...cells.map(c => amounts([c])), amounts(cells)].map(({ planned, actual, deviation }, index) => (
          <td key={index} className={row && cells[index] ? "relative" : undefined}>
            {row && cells[index] && (
              <button type="button" className="absolute inset-0 w-full cursor-pointer rounded-lg hover:bg-series-1/10 focus-visible:outline-2 focus-visible:outline-series-1"
                aria-label={`${label}, ${months[cells[index].month - 1]}, ${labels[0]} ${show(planned)}, ${labels[1]} ${show(actual)}`}
                onClick={() => onCell(row, cells[index].month)} />
            )}
            <div className="plan-values">
              <span className="text-series-1" title={labels[0]}>{show(planned)}</span>
              <span title={labels[1]}>{show(actual)}</span>
              <span title={labels[2]} className={tone(deviation, group.id === "expense")}>
                {deviation > 0 ? "+" : ""}{show(deviation)}
              </span>
            </div>
          </td>
        ))}
      </tr>
    );
  }

  return (
    <div className="plan-overview space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        {groups.map(({ id, label, cells, Icon }) => {
          const values = amounts(cells);
          return (
            <Card key={id} className="p-3 sm:p-4 [overflow-wrap:anywhere]">
              <div className="flex items-center gap-2 text-xs font-medium uppercase text-text-secondary">
                {label}
                <Icon size={16} className={cn("shrink-0", id === "free" ? "text-series-1" : id === "expense" ? "text-danger" : "text-success")} />
              </div>
              <div className="my-1 flex flex-wrap items-baseline justify-between gap-x-3 text-xl font-semibold tabular-nums xl:text-2xl">
                <span title={labels[1]}>{formatCurrency(values.actual)}</span>
                <span title={labels[2]} className={tone(values.deviation, id === "expense")}>{formatSignedCurrency(values.deviation)}</span>
              </div>
              <span className="text-xs tabular-nums text-text-secondary">{labels[0]} {formatCurrency(values.planned)}</span>
            </Card>
          );
        })}
      </div>
      <Card className="plan-scroll p-2 sm:p-3" key={quarter}>
        <table className={quarter ? "quarter" : ""} aria-label={t("planning.comparison")}>
          <thead>
            <tr>
              <th scope="col">{t("planning.category")} · {currency}</th>
              {[...groups[0].cells.map(c => months[c.month - 1]), t("planning.total")].map(label => (
                <th scope="col" key={label}>
                  {label}
                  <div className="plan-values">{labels.map(l => <span key={l}>{l}</span>)}</div>
                </th>
              ))}
            </tr>
          </thead>
          {groups.slice(0, 2).map(group => (
            <tbody key={group.id}>
              {line(group)}
              {!collapsed.includes(group.id) && overview.rows.filter(row => row.kind === group.id).map(row => line(group, row))}
            </tbody>
          ))}
          <tfoot>{line(groups[2])}</tfoot>
        </table>
      </Card>
    </div>
  );
}
