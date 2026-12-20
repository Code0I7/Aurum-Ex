import { MonthSelector } from "@/components/layout/MonthSelector";
import { YearSelector } from "@/components/layout/YearSelector";
import { useTransactionYears } from "@/hooks/useTransactions";
import { useSessionState } from "@/hooks/useSessionState";
import { Lightbulb, TrendingUp, TriangleAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { useAdvice } from "@/hooks/useAdvice";
import { displayDate } from "@/lib/dateField";
import { formatCurrency } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import { translateCategoryName } from "@/lib/categoryLabels";
import type { AdviceItem } from "@/types";

const TONE_STYLES: Record<AdviceItem["tone"], string> = {
  positive: "border-success/30 bg-success/10 text-success",
  warning: "border-danger/30 bg-danger/10 text-danger",
  neutral: "border-border bg-surface-1 text-text-primary",
};

const TONE_ICONS: Record<AdviceItem["tone"], typeof Lightbulb> = {
  positive: TrendingUp,
  warning: TriangleAlert,
  neutral: Lightbulb,
};

// Each advice key needs its own params → translated message mapping since
// some params (amounts) must be currency-formatted and category names
// translated before interpolation — unlike AlertBanner's alerts, which only
// ever interpolate raw numbers.
function adviceMessage(item: AdviceItem, t: ReturnType<typeof useTranslation>["t"]): string {
  switch (item.key) {
    case "daily_pressure":
      return t("advice.dailyPressure", {
        category: translateCategoryName(String(item.params.category)),
        amount: formatCurrency(Number(item.params.amount)),
        days: item.params.days,
      });
    case "goal_reached":
      return t("advice.goalReached", {
        goal: item.params.goal,
        amount: formatCurrency(Number(item.params.amount)),
      });
    case "goal_due_soon":
    case "goal_overdue":
      return t(item.key === "goal_overdue" ? "advice.goalOverdue" : "advice.goalDueSoon", {
        goal: item.params.goal,
        date: displayDate(String(item.params.date)),
        amount: formatCurrency(Number(item.params.amount)),
      });
    case "uncategorized_purchases":
      return t("advice.uncategorized", {
        count: item.params.count,
        amount: formatCurrency(Number(item.params.amount)),
      });
    case "repayments_above_purchases":
      return t("advice.repayments", {
        returned: formatCurrency(Number(item.params.returned)),
        purchases: formatCurrency(Number(item.params.purchases)),
      });
    case "rising_category":
      return t("advice.risingCategory", {
        category: translateCategoryName(String(item.params.category)),
        percent: item.params.percent,
        current: formatCurrency(Number(item.params.current)),
        average: formatCurrency(Number(item.params.average)),
      });
    case "unbudgeted_top_category":
      return t("advice.unbudgetedTopCategory", {
        category: translateCategoryName(String(item.params.category)),
        amount: formatCurrency(Number(item.params.amount)),
      });
    case "savings_rate_trend": {
      const diff = Number(item.params.diff);
      return t("advice.savingsRateTrend", { rate: item.params.rate, diff: `${diff > 0 ? "+" : ""}${diff}` });
    }
    case "budget_near_limit":
    case "budget_over_limit":
      return t(item.key === "budget_near_limit" ? "advice.budgetNearLimit" : "advice.budgetOverLimit", {
        category: translateCategoryName(String(item.params.category)),
        amount: formatCurrency(Number(item.params.amount)),
      });
    default:
      return item.key;
  }
}

export function AdvicePage() {
  const { t } = useTranslation();
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const [year, setYear] = useSessionState("aurum:advice-year", currentYear);
  const [month, setMonth] = useSessionState("aurum:advice-month", currentMonth);
  const { data: years } = useTransactionYears();
  const available = [...new Set([currentYear, currentYear - 1, year, ...(years ?? [])])].filter(y => y <= currentYear);
  const { data, isLoading, isError } = useAdvice(year, month);
  const items = data?.items ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <MonthSelector month={month} onChange={setMonth} maxMonth={year === currentYear ? currentMonth : 12} />
        </div>
        <YearSelector years={available} year={year} onChange={value => {
          setYear(value);
          if (value === currentYear && month > currentMonth) setMonth(currentMonth);
        }} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t("nav.advice")}</CardTitle>
        </CardHeader>
        <CardContent>
          {(year !== currentYear || month !== currentMonth) && (
            <p className="mb-3 text-xs text-text-muted">{t("advice.asOf")}</p>
          )}
          {isError ? <p role="alert">{t("planning.loadError")}</p> : isLoading ? (
            <p className="py-10 text-center text-sm text-text-muted">{t("common.loading")}</p>
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-sm text-text-muted">{t("advice.empty")}</p>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const Icon = TONE_ICONS[item.tone];
                return (
                  <div
                    key={item.key}
                    className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${TONE_STYLES[item.tone]}`}
                  >
                    <Icon size={16} className="mt-0.5 shrink-0" />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{adviceMessage(item, t)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
