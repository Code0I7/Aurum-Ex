import { useEffect, useRef } from "react";
import { getMonthLabels } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface MonthSelectorProps {
  maxMonth?: number;
  month: number; // 1-12
  onChange: (month: number) => void;
}

export function MonthSelector({ month, onChange, maxMonth = 12 }: MonthSelectorProps) {
  const { language } = useTranslation();
  const monthLabels = getMonthLabels(language);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = strip.current;
    const button = node?.children[month - 1];
    if (!node || !button) return;
    const bounds = node.getBoundingClientRect();
    const active = button.getBoundingClientRect();
    const scale = bounds.width / node.offsetWidth;
    if (scale && (active.left < bounds.left || active.right > bounds.right)) {
      node.scrollLeft += (active.left - bounds.left + (active.width - bounds.width) / 2) / scale;
    }
  }, [month, language, maxMonth]);

  return (
    <div ref={strip} className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {monthLabels.slice(0, maxMonth).map((label, index) => {
        const value = index + 1;
        const active = value === month;
        return (
          <button
            key={label}
            aria-pressed={active}
            type="button"
            onClick={() => onChange(value)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
              active
                ? "border-series-6 bg-series-6 text-white"
                : "border-border bg-surface-1 text-text-secondary hover:bg-surface-2"
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
