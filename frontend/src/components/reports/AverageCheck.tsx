import { formatCurrency } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";

export function AverageCheck({ amount, transaction_count }: { amount: string; transaction_count?: number }) {
  const { t } = useTranslation();
  if (!transaction_count) return null;
  return (
    <span className="flex w-full flex-wrap justify-between gap-x-2 text-xs tabular-nums text-text-muted [overflow-wrap:anywhere] @min-[30rem]:w-32 @min-[30rem]:flex-col @min-[30rem]:text-right">
      <span>{t("reports.averageCheck")}</span>
      <span className="font-medium text-text-secondary">{formatCurrency(Number(amount) / transaction_count)}</span>
    </span>
  );
}
