import { AccountCard } from "@/components/settings/AccountCard";
import { AlertThresholdsCard } from "@/components/settings/AlertThresholdsCard";
import { BackupCard } from "@/components/settings/BackupCard";
import { CurrencyCard } from "@/components/settings/CurrencyCard";
import { ImportCard } from "@/components/settings/ImportCard";
import { PreferencesCard } from "@/components/settings/PreferencesCard";
import { ViewDefaultsCard } from "@/components/settings/ViewDefaultsCard";
import { useHealth } from "@/hooks/useHealth";
import { DashboardDisplayCard } from "@/components/settings/DashboardDisplayCard";
import { useTranslation } from "@/lib/i18n";

export function SettingsPage() {
  // Purely informational — if /api/health hasn't answered yet (or is
  // unreachable), just show nothing rather than a loading/error state for
  // one line of fine print.
  const { t } = useTranslation();
  const { data: health } = useHealth();

  return (
    <div className="space-y-5">
      <PreferencesCard />
      <ViewDefaultsCard />
      <DashboardDisplayCard />
      <CurrencyCard />
      <AccountCard />
      <AlertThresholdsCard />
      <ImportCard />
      <BackupCard />
      {health?.version && (
        <p className="text-center text-xs text-text-muted">
          {t("settings.version", { version: health.version })}
        </p>
      )}
    </div>
  );
}
