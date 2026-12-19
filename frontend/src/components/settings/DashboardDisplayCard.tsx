import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { useLocalStorageState } from "@/hooks/useLocalStorageState";
import { useTranslation } from "@/lib/i18n";

export function DashboardDisplayCard() {
  const { t } = useTranslation();
  const [showSpending, setShowSpending] = useLocalStorageState("aurum:dashboard-spending", false);
  const [showDeficit, setShowDeficit] = useLocalStorageState("aurum:dashboard-deficit", false);
  const [showAverage, setShowAverage] = useLocalStorageState("aurum:report-average-check", false);

  return (
    <Card>
      <CardHeader><CardTitle>{t("settings.dashboardDisplay")}</CardTitle></CardHeader>
      <CardContent className="space-y-2 text-sm">
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-text-primary" checked={showSpending} onChange={(event) => setShowSpending(event.target.checked)} />
          {t("dashboard.showSpendingRate")}
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-text-primary" checked={showDeficit} onChange={(event) => setShowDeficit(event.target.checked)} />
          {t("dashboard.showDeficit")}
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-text-primary" checked={showAverage} onChange={(event) => setShowAverage(event.target.checked)} />
          {t("reports.showAverage")}
        </label>
      </CardContent>
    </Card>
  );
}
