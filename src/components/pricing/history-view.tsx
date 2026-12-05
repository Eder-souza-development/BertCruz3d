// Tela do histórico de cálculos: busca com atraso (debounce), ordenação, filtro de datas, paginação, detalhes e exclusão com confirmação.
"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { SearchInput } from "@/components/common/search-input";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/client-api";
import { formatBRL, formatWeight } from "@/lib/format";
import type { CalculationDTO } from "@/modules/pricing/history/service";
import { CalculationDetailsDialog } from "./calculation-details-dialog";
import { CalculationHistoryCard } from "./calculation-history-card";

type Page = { items: CalculationDTO[]; page: number; totalPages: number; total: number };
type Loaded = { key: string; data: Page | null; error?: string };
const SORTS = [
  ["createdAt:desc", "Mais recentes"], ["createdAt:asc", "Mais antigos"], ["productName:asc", "Nome (A-Z)"],
  ["suggestedPrice:desc", "Maior preço"], ["suggestedPrice:asc", "Menor preço"], ["weightGrams:desc", "Maior peso"],
] as const;

export function HistoryView() {
  const [q, setQ] = useState(""); const [dq, setDq] = useState("");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [sort, setSort] = useState<string>("createdAt:desc");
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [view, setView] = useState<CalculationDTO | null>(null);
  const [del, setDel] = useState<CalculationDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reload, setReload] = useState(0);

  // Busca com atraso (debounce de 300 ms): só consulta o servidor quando a pessoa para de digitar e volta à página 1.
  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const [s0, o0] = sort.split(":");
  const params = new URLSearchParams({ sort: s0, order: o0, page: String(page) });
  if (dq) params.set("q", dq);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  // "key" identifica a consulta atual (filtros + contador de recarga). Serve para saber se o que está na tela é a resposta mais nova.
  const key = `${params}|${reload}`;

  // Busca os dados quando a consulta muda. O AbortController cancela a anterior: uma resposta antiga nunca sobrescreve a nova.
  useEffect(() => {
    const ctl = new AbortController();
    void (async () => {
      const r = await apiFetch<Page>(`/api/pricing/history?${key.split("|")[0]}`, { signal: ctl.signal });
      if (ctl.signal.aborted) return;
      setLoaded(r.ok ? { key, data: r.data } : { key, data: null, error: r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error });
    })();
    return () => ctl.abort();
  }, [key]);

  const loading = loaded?.key !== key;
  const data = loaded?.data ?? null;
  const error = loaded?.error;

  const copy = async (i: CalculationDTO) => {
    try { await navigator.clipboard.writeText(`${i.productName} — ${formatWeight(i.weightGrams)} → ${formatBRL(i.suggestedPrice)}`); toast.success("Resultado copiado."); } catch { toast.error("Não foi possível copiar."); }
  };
  const confirmDelete = async () => {
    if (!del) return;
    setDeleting(true);
    const r = await apiFetch(`/api/pricing/history/${del.id}`, { method: "DELETE" });
    setDeleting(false);
    if (r.ok || r.status === 404) { toast.success("Cálculo excluído."); setDel(null); if (data && data.items.length === 1 && page > 1) setPage(page - 1); else setReload((n) => n + 1); }
    else toast.error(r.error);
  };

  return (
    <div className="space-y-5">
      <div className="grid items-end gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <SearchInput placeholder="Buscar pela peça" aria-label="Buscar pelo nome da peça" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="text-xs text-muted-foreground">De<Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="Data inicial" /></label>
        <label className="text-xs text-muted-foreground">Até<Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="Data final" /></label>
        <label className="text-xs text-muted-foreground">Ordenar por
          <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label="Ordenar por" className="h-9 w-full rounded-lg border bg-white px-2 text-sm text-foreground">
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>

      {loading && !data ? <LoadingSkeleton rows={3} /> : error ? (
        <ErrorState description={error} action={<Button onClick={() => setReload((n) => n + 1)}>Tentar novamente</Button>} />
      ) : data && data.items.length === 0 ? (
        <EmptyState title={dq || from || to ? "Nenhum cálculo encontrado" : "Nenhum cálculo salvo"} description={dq || from || to ? "Ajuste os filtros." : "Salve um cálculo na calculadora para vê-lo aqui."} />
      ) : data && (
        <>
          <ul className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${loading ? "opacity-60" : ""}`}>
            {data.items.map((i) => <CalculationHistoryCard key={i.id} item={i} onView={() => setView(i)} onCopy={() => copy(i)} onDelete={() => setDel(i)} />)}
          </ul>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{data.total} {data.total === 1 ? "cálculo" : "cálculos"}</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} aria-label="Página anterior"><ChevronLeft size={16} /></Button>
              <span>Página {data.page} de {data.totalPages}</span>
              <Button size="sm" variant="outline" disabled={page >= data.totalPages || loading} onClick={() => setPage(page + 1)} aria-label="Próxima página"><ChevronRight size={16} /></Button>
            </div>
          </div>
        </>
      )}

      <CalculationDetailsDialog item={view} onClose={() => setView(null)} onCopy={copy} />
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} destructive title="Excluir cálculo?"
        description={del ? `O cálculo "${del.productName}" será excluído do histórico. Esta ação não pode ser desfeita.` : ""} confirmLabel="Excluir" pending={deleting} onConfirm={confirmDelete} />
    </div>
  );
}
