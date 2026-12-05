// Lista paginada de vendas por status, com busca, ordenação, filtro de datas e soma dos valores.
"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { SearchInput } from "@/components/common/search-input";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/client-api";
import { formatBRL } from "@/lib/format";
import type { OrderListItem } from "@/modules/orders/service";
import type { OrderStatus } from "@/modules/orders/transitions";
import { OrderCard } from "./order-card";

// Resposta da API de listagem (uma página de vendas + total e soma dos valores do filtro).
type Page = { items: OrderListItem[]; page: number; totalPages: number; total: number; sumSalePrice: string };
type Loaded = { key: string; data: Page | null; error?: string };

/** Lista de vendas de um status. "onChanged" (mudança de status) recarrega a lista. */
export function OrdersList({ status, emptyTitle, emptyHint }: { status: OrderStatus; emptyTitle: string; emptyHint?: string }) {
  const [q, setQ] = useState(""); const [dq, setDq] = useState("");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  // Busca com atraso (debounce de 300 ms): só consulta o servidor quando a pessoa para de digitar e volta à página 1.
  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const params = new URLSearchParams({ status, page: String(page) });
  if (dq) params.set("q", dq);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  // "key" identifica a consulta atual (filtros + contador de recarga). Serve para saber se o que está na tela é a resposta mais nova.
  const key = `${params}|${reload}`;

  // Busca os dados quando a consulta muda. O AbortController cancela a anterior: uma resposta antiga nunca sobrescreve a nova.
  useEffect(() => {
    const ctl = new AbortController();
    void (async () => {
      const r = await apiFetch<Page>(`/api/orders?${key.split("|")[0]}`, { signal: ctl.signal });
      if (ctl.signal.aborted) return;
      setLoaded(r.ok ? { key, data: r.data } : { key, data: null, error: r.fieldErrors ? Object.values(r.fieldErrors)[0] : r.error });
    })();
    return () => ctl.abort();
  }, [key]);

  const loading = loaded?.key !== key;
  const data = loaded?.data ?? null;
  const filtered = !!(dq || from || to);
  const changed = () => { if (data && data.items.length === 1 && page > 1) setPage(page - 1); else setReload((n) => n + 1); };

  return (
    <div className="space-y-5">
      <div className="grid items-end gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2"><SearchInput placeholder="Buscar por produto ou comprador" aria-label="Buscar por produto ou comprador" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <label className="text-xs text-muted-foreground">Data da venda — de<Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="Data da venda inicial" /></label>
        <label className="text-xs text-muted-foreground">Data da venda — até<Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="Data da venda final" /></label>
      </div>

      {status === "COMPLETED" && data && !loaded?.error && (
        <p data-testid="sum-completed" className="rounded-xl border bg-white px-4 py-3 text-sm">
          Soma dos valores concluídos: <strong className="text-base">{formatBRL(data.sumSalePrice)}</strong>
          <span className="block text-xs text-muted-foreground">Soma dos valores combinados nas vendas concluídas. Não representa dinheiro recebido, saldo ou lucro.</span>
        </p>
      )}

      {loading && !data ? <LoadingSkeleton rows={3} /> : loaded?.error ? (
        <ErrorState description={loaded.error} action={<Button onClick={() => setReload((n) => n + 1)}>Tentar novamente</Button>} />
      ) : data && data.items.length === 0 ? (
        <EmptyState title={filtered ? "Nenhuma venda encontrada" : emptyTitle} description={filtered ? "Ajuste os filtros." : emptyHint} />
      ) : data && (
        <>
          <ul className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${loading ? "opacity-60" : ""}`}>
            {data.items.map((o) => <OrderCard key={o.id} order={o} onChanged={changed} />)}
          </ul>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{data.total} {data.total === 1 ? "venda" : "vendas"}</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} aria-label="Página anterior"><ChevronLeft size={16} /></Button>
              <span>Página {data.page} de {data.totalPages}</span>
              <Button size="sm" variant="outline" disabled={page >= data.totalPages || loading} onClick={() => setPage(page + 1)} aria-label="Próxima página"><ChevronRight size={16} /></Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
