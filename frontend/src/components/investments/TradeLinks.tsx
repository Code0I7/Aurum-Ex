import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { fetchTransactions } from "@/api/transactions";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { formatCurrency, formatTransactionDate } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";

export function TradeLinks({ tradeId }: { tradeId: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<number[]>();
  const client = useQueryClient();
  const path = `/investments/trades/${tradeId}/links`;
  const links = useQuery({ queryKey: [path], queryFn: () => api.get<number[]>(path), enabled: open });
  const selected = draft ?? links.data ?? [];
  const tx = useQuery({
    queryKey: ["trade-options", search, page],
    queryFn: () => fetchTransactions({ search: search.trim() || undefined, page, page_size: 10, include_excluded: true }),
    enabled: open,
  });
  const save = useMutation({
    mutationFn: () => api.put<number[]>(path, selected),
    onSuccess: ids => {
      client.setQueryData([path], ids);
      setDraft(undefined);
      setOpen(false);
    },
  });
  return <div className="min-w-0 basis-full text-xs">
    <button type="button" className="py-1 text-accent" aria-expanded={open}
      onClick={() => { setOpen(!open); setDraft(undefined); }}>
      {t("card.links")}{links.data && ` (${links.data.length})`}
    </button>
    {open && <div className="grid min-w-0 gap-2 rounded-xl bg-surface-2 p-2">
      <Input maxLength={255} aria-label={t("card.search")} placeholder={t("card.search")} value={search}
        onChange={e => { setSearch(e.target.value); setPage(1); }} />
      <div className="flex flex-wrap gap-1">
        {selected.map(id => <button key={id} type="button" className="rounded bg-surface px-2 py-1"
          disabled={save.isPending} onClick={() => setDraft(selected.filter(i => i !== id))}>#{id} ×</button>)}
      </div>
      {(links.isError || tx.isError || save.isError) && <p role="alert">{t("card.error")}</p>}
      {links.data && tx.data?.items.map(row => (
        <label key={row.id} className="flex items-start gap-2 py-1 [overflow-wrap:anywhere]">
          <input type="checkbox" checked={selected.includes(row.id)} disabled={save.isPending}
            onChange={e => setDraft(e.target.checked ? [...selected, row.id] : selected.filter(id => id !== row.id))} />
          <span>#{row.id} · {formatTransactionDate(row.date, true)} · {row.account.name} · {formatCurrency(row.amount, row.currency)} {row.description}</span>
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>‹</button>
        {page}
        <button type="button" disabled={page * 10 >= (tx.data?.total ?? 0)} onClick={() => setPage(page + 1)}>›</button>
        <Button type="button" disabled={!draft || save.isPending} onClick={() => save.mutate()}>{t("common.save")}</Button>
      </div>
    </div>}
  </div>;
}
