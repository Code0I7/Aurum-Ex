import { useLocalStorageState } from "@/hooks/useLocalStorageState";
import { AverageCheck } from "@/components/reports/AverageCheck";
import { useState } from "react";
import { SquareDivide } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { CategoryBreakdownModal } from "@/components/categories/CategoryBreakdownModal";
import { getCategoryIcon } from "@/lib/icons";
import { formatCurrency } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import { translateCategoryName } from "@/lib/categoryLabels";
import type { CategoryRankingItem } from "@/types";

interface CategoryRankingCardProps {
  items: CategoryRankingItem[];
  isLoading: boolean;
  selectedCategoryId: number | null;
  onSelectCategory: (categoryId: number) => void;
}

/** Ranks every expense category by total spent over the currently selected
 * period — unlike the Dashboard breakdown (locked to one month) or the
 * detail chart below (locked to one category), this is "which category
 * costs the most" across the whole range at once. Clicking a row drills
 * into that category in the detail chart/transaction list below. */
export function CategoryRankingCard({ items, isLoading, selectedCategoryId, onSelectCategory }: CategoryRankingCardProps) {
  const [showAverage] = useLocalStorageState("aurum:report-average-check", false);
  const { t } = useTranslation();
  // The subcategory breakdown lives in a modal, not expanded inline — a
  // category with many subcategories would otherwise push the whole ranking
  // list taller and shift every row below it.
  const [breakdownItem, setBreakdownItem] = useState<CategoryRankingItem | null>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("reports.categoryRankingTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="py-10 text-center text-sm text-text-muted">{t("common.loading")}</p>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-sm text-text-muted">{t("reports.noRankingData")}</p>
        ) : (
          <ul className="@container divide-y divide-gridline">
            {items.map((item, index) => {
              const Icon = getCategoryIcon(item.icon);
              const isSelected = item.category_id === selectedCategoryId;
              const hasChildren = item.children.length > 0;
              return (
                <li key={item.category_id}>
                  <div
                    /* pr-3: сумма — последнее, что стоит в строке, и без
                       отступа она упиралась в край карточки, а у выделенной
                       строки ещё и вылезала за скруглённый угол подсветки. */
                    className={`relative flex items-center gap-1 rounded-lg px-1 @min-[18rem]:pl-0 @min-[18rem]:pr-3 transition-colors hover:bg-surface-2 ${
                      isSelected ? "bg-surface-2" : ""
                    }`}
                  >
                    {/* Fixed-width slot on every row, populated or not — the
                        amount column at the row's end must stay flush right
                        the same way whether or not this row has a
                        breakdown to open. */}
                    <span className="absolute right-0 top-1 @min-[18rem]:static @min-[18rem]:ml-1 flex h-8 w-7 shrink-0 items-center justify-center">
                      {hasChildren && (
                        <button
                          type="button"
                          aria-label={t("common.expand")}
                          onClick={() => setBreakdownItem(item)}
                          className="rounded-md p-1.5 text-text-muted hover:text-text-primary"
                        >
                          <SquareDivide size={14} />
                        </button>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectCategory(item.category_id)}
                      className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-left"
                    >
                      <span className="hidden @min-[24rem]:inline w-4 shrink-0 text-right text-xs tabular-nums text-text-muted">{index + 1}</span>
                      <span
                        className="hidden @min-[18rem]:flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                        style={{ backgroundColor: `${item.color}26` }}
                      >
                        <Icon size={15} style={{ color: item.color }} />
                      </span>
                      <span className={`min-w-0 flex-[1_1_6rem] [overflow-wrap:anywhere] text-sm text-text-primary ${hasChildren ? "pr-6 @min-[18rem]:pr-0" : ""}`}>
                        {translateCategoryName(item.name)}
                      </span>
                      <span className="hidden w-16 shrink-0 items-center @min-[38rem]:flex">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                          <span
                            className="block h-full rounded-full"
                            style={{ width: `${item.percent}%`, backgroundColor: item.color }}
                          />
                        </span>
                      </span>
                      {showAverage && <AverageCheck {...item} />}
                      <span className="@min-[18rem]:w-9 shrink-0 text-right text-xs text-text-muted tabular-nums">
                        {item.percent.toFixed(0)}%
                      </span>
                      <span className="ml-auto min-w-0 text-right text-xs @min-[18rem]:text-sm font-medium tabular-nums text-text-primary [overflow-wrap:anywhere] @min-[30rem]:w-24">
                        {formatCurrency(item.amount)}
                      </span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      {breakdownItem && (
        <CategoryBreakdownModal
          open
          showAverage={showAverage}
          onClose={() => setBreakdownItem(null)}
          categoryId={breakdownItem.category_id}
          categoryName={breakdownItem.name}
          totalAmount={breakdownItem.amount}
          children={breakdownItem.children}
        />
      )}
    </Card>
  );
}
