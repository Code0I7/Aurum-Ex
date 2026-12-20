import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { useTranslation } from "@/lib/i18n";
import type { Account } from "@/types";
import { brands, detectBrand } from "./cardBrands";

export function CardPreview({ account, icon: Icon }: { account: Account; icon: LucideIcon }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const brand = account.card_brand ? brands.find(b => b.id === account.card_brand)
    : detectBrand(account.bank?.name ?? "") ?? detectBrand(account.name);
  const color = account.color ?? brand?.color ?? account.bank?.color ?? "#435069";
  const logo = brand ? (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" strokeWidth="2.7"
      stroke={brand.id === "tbank" ? "#151515" : "white"}><path d={brand.path} /></svg>
  ) : <Icon size={16} />;
  return <>
    <button type="button" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2"
      style={{ backgroundColor: brand?.color }} aria-label={t("card.title") + " · " + account.name}
      onClick={() => setOpen(true)}>{logo}</button>
    {open && <Dialog open onClose={() => setOpen(false)} title={account.name}>
      <div className="mx-auto flex min-h-48 max-w-sm flex-col justify-between gap-6 rounded-2xl p-4 text-white shadow-lg [overflow-wrap:anywhere]"
        style={{ background: `linear-gradient(125deg, #0006, #000a), ${color}` }}>
        <div className="flex flex-wrap items-center gap-2 font-semibold">
          <span className="grid size-9 place-items-center rounded-full" style={{ backgroundColor: brand?.color }}>{logo}</span>
          {brand ? t(`card.${brand.id}`) : account.bank?.name}
        </div>
        {account.card_last4 && <div className="font-mono tracking-widest">•••• {account.card_last4}</div>}
        <div className="flex flex-wrap items-end justify-between gap-2 text-sm">
          <div className="min-w-0">
            <div>{account.name}</div>
            <div className="text-xs text-white/80">{account.currency}</div>
          </div>
          {account.card_scheme && (
            <span className="ml-auto max-w-full rounded-md border border-white/30 bg-black/25 px-2 py-1 text-right text-xs font-semibold tracking-wide">
              {t(`card.scheme.${account.card_scheme}`)}
            </span>
          )}
        </div>
      </div>
    </Dialog>}
  </>;
}
