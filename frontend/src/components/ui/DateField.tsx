import { useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { displayDate, maskDateInput, parseDateInput } from "@/lib/dateField";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Input } from "./Input";

interface DateFieldProps {
  id?: string;
  value: string;
  onValueChange: (iso: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  className?: string;
  "aria-label"?: string;
}

// Порядок частей нативной даты задаёт ОС. Календарь оставляем браузеру,
// а текст и промежуточный ввод храним отдельно от ISO-значения формы.
export function DateField({ id, value, onValueChange, min, max, required, className, ...label }: DateFieldProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<{ source: string; text: string } | null>(null);
  const calendar = useRef<HTMLInputElement>(null);
  const text = draft?.source === value ? draft.text : displayDate(value);
  const message = draft?.source === value ? t("date.invalid") : "";

  function change(next: string) {
    const iso = parseDateInput(next);
    if (iso === null || (iso && ((min && iso < min) || (max && iso > max)))) {
      setDraft({ source: value, text: next });
      return;
    }
    setDraft(null);
    onValueChange(iso);
  }

  return (
    <span className={cn("@container relative block w-full min-w-0", className)}>
      <Input
        {...label}
        id={id}
        required={required}
        inputMode="numeric"
        placeholder={t("date.placeholder")}
        value={text}
        aria-invalid={message ? true : undefined}
        ref={(input) => { input?.setCustomValidity(message); }}
        className="pr-10 tabular-nums user-invalid:border-danger @max-[9rem]:pl-1 @max-[9rem]:text-xs"
        onChange={(event) => change(maskDateInput(event.target.value))}
      />
      <button
        type="button"
        aria-label={t("date.calendar")}
        className="absolute inset-y-0 right-px flex w-10 items-center justify-end pr-[var(--field-icon-inset)] text-text-secondary hover:text-text-primary"
        onClick={() => {
          const input = calendar.current;
          if (input?.showPicker) input.showPicker();
          else input?.click();
        }}
      >
        <CalendarDays className="size-4 shrink-0" />
      </button>
      <input
        ref={calendar}
        type="date"
        aria-hidden="true"
        tabIndex={-1}
        min={min}
        max={max}
        value={value}
        className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0"
        onChange={(event) => change(displayDate(event.target.value))}
      />
    </span>
  );
}
