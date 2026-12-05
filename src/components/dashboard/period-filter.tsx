// Seletor de período do dashboard; no modo personalizado valida as datas antes de aplicar (atualiza a URL).
"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PERIODS, PERIOD_LABEL, type Period } from "@/modules/dashboard/period";

export function DashboardPeriodFilter({ period, startDate, endDate }: { period: Period; startDate?: string; endDate?: string }) {
  const router = useRouter();
  const [p, setP] = useState<Period>(period);
  const [s, setS] = useState(startDate ?? "");
  const [e, setE] = useState(endDate ?? "");
  const [err, setErr] = useState<string | null>(null);
  const go = (next: Period) => {
    if (next === "custom") {
      if (!s || !e) { setErr("Informe a data inicial e a final."); return; }
      if (s > e) { setErr("A data final deve ser igual ou posterior à inicial."); return; }
      router.push(`/admin/dashboard?period=custom&startDate=${s}&endDate=${e}`);
    } else router.push(next === "all" ? "/admin/dashboard" : `/admin/dashboard?period=${next}`);
  };
  const cls = "h-9 rounded-md border bg-white px-2 text-sm";
  return (
    <div className="flex flex-wrap items-end gap-3" data-testid="period-filter">
      <label className="text-sm font-medium">Período
        <select className={`${cls} mt-1 block`} value={p} onChange={(ev) => { const v = ev.target.value as Period; setP(v); setErr(null); if (v !== "custom") go(v); }}>
          {PERIODS.map((k) => <option key={k} value={k}>{PERIOD_LABEL[k]}</option>)}
        </select>
      </label>
      {p === "custom" && (
        <>
          <label className="text-sm font-medium">De<input type="date" className={`${cls} mt-1 block`} value={s} onChange={(ev) => setS(ev.target.value)} /></label>
          <label className="text-sm font-medium">Até<input type="date" className={`${cls} mt-1 block`} value={e} onChange={(ev) => setE(ev.target.value)} /></label>
          <Button type="button" onClick={() => go("custom")}>Aplicar</Button>
        </>
      )}
      {err && <p role="alert" className="w-full text-sm text-red-700">{err}</p>}
    </div>
  );
}
