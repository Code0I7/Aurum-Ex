import { useSettlements, useSettlementSummary } from "@/hooks/useDebts";
import { formatSignedCurrency } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";

export function DebtBalance() {
  const { t } = useTranslation();
  const { data: summary } = useSettlementSummary();
  const { data: settlements } = useSettlements();
  if (!summary || !settlements) return null;

  const outstanding = settlements.filter((item) => Number(item.balance) !== 0);

  return (
    <details className="min-w-0 break-words rounded-lg border border-border bg-surface-1 p-3 text-sm">
      <summary className="cursor-pointer">
        {t("dashboard.debtBalance")}: {formatSignedCurrency(Number(summary.owed_to_me) - Number(summary.owed_by_me))}
      </summary>
      {outstanding.length ? (
        <ul className="mt-2 space-y-2">
          {outstanding.map((item) => (
            <li key={item.counterparty_id} className="flex flex-wrap justify-between gap-x-2">
              <span className="min-w-0">{item.name}</span>
              <span>{formatSignedCurrency(Number(item.balance))}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-text-muted">{t("dashboard.noOutstandingDebt")}</p>}
    </details>
  );
}
