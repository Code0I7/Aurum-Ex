import type {
  InputHTMLAttributes,
  LabelHTMLAttributes,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { ChevronDown } from "lucide-react";
import { HelpBadge } from "@/components/ui/HelpBadge";
import type { TranslationKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return (
    <input
      className={cn(
        "h-9 min-w-0 w-full rounded-lg border border-border bg-surface-1 px-3 text-sm text-text-primary outline-none focus:border-series-1",
        className
      )}
      {...props}
    />
  );
}

/** Многострочное поле там, где текст заведомо не в одну строку: условия
 *  по кредиту, заметка к цели. Высота задаётся строками, а не пикселями,
 *  чтобы поле следовало за размером интерфейса. */
export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-text-primary outline-none focus:border-series-1",
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  const dropdown = !props.multiple && (props.size ?? 1) <= 1;
  return (
    <span className={cn("relative block w-full min-w-0", className)}>
      <select
        className={cn(
          "w-full rounded-lg border border-border bg-surface-1 px-3 text-sm text-text-primary outline-none focus:border-series-1 disabled:opacity-50",
          dropdown && "h-9 appearance-none truncate pr-10"
        )}
        {...props}
      >
        {children}
      </select>
      {dropdown && (
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-[calc(var(--field-icon-inset)+1px)] top-1/2 size-4 -translate-y-1/2 text-text-muted"
        />
      )}
    </span>
  );
}

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1 block text-xs font-medium text-text-secondary", className)} {...props} />;
}

/**
 * Подпись поля со значком объяснения.
 *
 * Объяснение прячется в кружок, а не стоит абзацем под полем. В форме
 * операции таких абзацев было четыре, и вместе они занимали больше места,
 * чем сами поля: человек, заполнивший эту форму двести раз, читает их не с
 * первого раза, а ни одного.
 *
 * Значок стоит рядом с подписью, а НЕ внутри неё: щелчок по кнопке внутри
 * <label> заодно переключает поле, и у галочки это означало бы, что
 * объяснение её и включает.
 */
export function LabelWithHelp({
  htmlFor,
  hintKey,
  children,
}: {
  htmlFor?: string;
  hintKey: TranslationKey;
  children: ReactNode;
}) {
  return (
    <div className="mb-1 flex items-center gap-1.5">
      <Label htmlFor={htmlFor} className="mb-0">
        {children}
      </Label>
      <HelpBadge hintKey={hintKey} />
    </div>
  );
}
