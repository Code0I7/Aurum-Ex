import { DateField } from "@/components/ui/DateField";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus, X } from "lucide-react";
import type { CustomDateRange } from "@/lib/dateRange";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface YearDropdownProps {
  years: number[];
  year: number;
  onChange: (year: number) => void;
  onAdd?: (year: number) => void;
  onRemove?: (year: number) => void;
  canRemove?: (year: number) => boolean;
}

/** Compact single-year dropdown, most recent year first. Shared building
 * block behind YearSelector below. */
function YearDropdown({ years, year, onChange, onAdd, onRemove, canRemove }: YearDropdownProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const sortedYears = [...years].sort((a, b) => b - a);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup={onAdd ? "dialog" : "listbox"}
        aria-expanded={open}
        className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-1 pl-3 pr-[var(--field-icon-inset)] text-sm font-medium text-text-primary transition-colors hover:bg-surface-2"
      >
        {year}
        <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-text-muted transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div role={onAdd ? "dialog" : undefined} aria-label={onAdd ? t("planning.addYear") : undefined}
          className={cn("absolute right-0 top-full z-20 mt-1.5 rounded-lg border border-border bg-surface-1 py-1 shadow-lg", onAdd ? "w-28" : "w-24")}>
          {onAdd && (
            <form className="flex items-center border-b border-border px-1 pb-1" onSubmit={event => {
              event.preventDefault();
              onAdd(Number(new FormData(event.currentTarget).get("year")));
              setOpen(false);
            }}>
              <input name="year" type="number" min={1970} max={2200} required placeholder={String(year)}
                aria-label={t("planning.addYear")} className="h-8 min-w-0 flex-1 rounded-md bg-surface-2 px-2 text-sm" />
              <button type="submit" aria-label={t("planning.addYear")} className="grid size-8 place-items-center rounded-md text-accent hover:bg-surface-2">
                <Plus size={16} />
              </button>
            </form>
          )}
          <ul role={onAdd ? undefined : "listbox"} className="max-h-64 overflow-y-auto">
          {sortedYears.map((value) => {
            const active = value === year;
            return (
              <li key={value} className="flex items-center">
                <button
                  type="button"
                  role={onAdd ? undefined : "option"}
                  aria-current={onAdd && active ? "true" : undefined}
                  aria-selected={onAdd ? undefined : active}
                  onClick={() => {
                    onChange(value);
                    setOpen(false);
                  }}
                  className={cn(
                    "block w-full px-3 py-1.5 text-left text-sm transition-colors",
                    active ? "bg-surface-2 font-semibold text-text-primary" : "text-text-secondary hover:bg-surface-2"
                  )}
                >
                  {value}
                </button>
                {onRemove && canRemove?.(value) && (
                  <button type="button" onClick={() => onRemove(value)}
                    title={t("planning.removeYear", { year: value })}
                    aria-label={t("planning.removeYear", { year: value })}
                    className="mr-1 grid size-8 shrink-0 place-items-center rounded-md text-text-muted hover:bg-surface-2 hover:text-danger">
                    <X size={14} />
                  </button>
                )}
              </li>
            );
          })}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Sits to the right of MonthSelector instead of competing with it as a
 * second row of pills. */
export function YearSelector(props: YearDropdownProps) {
  return <YearDropdown {...props} />;
}

interface DateRangeSelectorProps {
  /** Годы, в которых есть записи. Нужны не для выбора, а для границ: дальше
   *  них данных нет, и предлагать 1998-й незачем. */
  years: number[];
  value: CustomDateRange;
  onChange: (range: CustomDateRange) => void;
}

/**
 * Свой период двумя датами — для пресета «свой» на страницах капитала,
 * движения денег и отчётов.
 *
 * Раньше здесь стояли два списка лет, и срез за март–май 2024 выразить было
 * нечем. Пресеты рядом никуда не делись: «этот год» и «пять лет» отвечают
 * на частые вопросы одним щелчком, а даты нужны там, где вопрос редкий.
 *
 * Границы не дают уйти туда, где записей нет, а порядок сохраняется
 * подтягиванием второй даты, а не отказом: перевёрнутый период — это не
 * выбор, а опечатка, и чинить её молча лучше, чем спорить с человеком.
 */
export function DateRangeSelector({ years, value, onChange }: DateRangeSelectorProps) {
  const { t } = useTranslation();
  const known = years.length > 0 ? years : [new Date().getFullYear()];
  const min = `${Math.min(...known)}-01-01`;
  const max = `${Math.max(...known, new Date().getFullYear())}-12-31`;

  const field = "w-40 max-w-full";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <DateField
        value={value.from}
        min={min}
        max={max}
        aria-label={t("reports.rangeFrom")}
        onValueChange={(iso) =>
          onChange({ from: iso, to: laterOf(value.to, iso) })
        }
        className={field}
      />
      <span className="text-sm text-text-muted">-</span>
      <DateField
        value={value.to}
        min={min}
        max={max}
        aria-label={t("reports.rangeTo")}
        onValueChange={(iso) =>
          onChange({ from: earlierOf(value.from, iso), to: iso })
        }
        className={field}
      />
    </div>
  );
}

/** Сравнение «ГГГГ-ММ-ДД» строками: формат с фиксированной шириной, и
 *  лексикографический порядок у него совпадает с хронологическим. */
function laterOf(a: string, b: string): string {
  return a >= b ? a : b;
}

function earlierOf(a: string, b: string): string {
  return a <= b ? a : b;
}
