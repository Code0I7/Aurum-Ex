import { formatCurrency } from "@/lib/format";
import { getShowCents } from "@/lib/i18n";
import type { DashboardAccountBalance } from "@/types";

export function formatGoalShortfall({
  balance, reserved, currency,
}: Pick<DashboardAccountBalance, "balance" | "reserved" | "currency">): string | null {
  // Долг без резерва сам по себе не означает нехватку денег на цели.
  const reservedCents = Math.round(Number(reserved) * 100);
  const missingCents = reservedCents - Math.round(Number(balance) * 100);
  if (reservedCents <= 0 || missingCents <= 0) return null;

  // При отключённых копейках маленький дефицит выглядел бы как «не хватает 0 ₽».
  return formatCurrency(missingCents / 100, currency, missingCents < 100 || getShowCents());
}
