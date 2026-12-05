// Seção 'Backup e recuperação' em Configurações: estado do serviço, backup manual, progresso, configuração, lista com download e instruções.
// Atualiza sozinha (a cada 2,5 s durante um backup).
"use client";
import { AlertTriangle, CheckCircle2, CircleDashed, Download, HardDriveDownload, Loader2, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/client-api";
import { formatDateTimeBR } from "@/lib/format";
import type { BackupFile, BackupRun, getOverview } from "@/modules/backup/control";
import { FREQUENCIES, FREQUENCY_LABEL, WEEKDAYS, type BackupConfig } from "@/modules/backup/schemas";

type Overview = ReturnType<typeof getOverview>;
const CATEGORY_LABEL: Record<string, string> = { daily: "Diário", weekly: "Semanal", monthly: "Mensal", manual: "Manual" };
const STATE_LABEL: Record<string, string> = { waiting: "Aguardando", running: "Em execução", validating: "Validando", completed: "Concluído", failed: "Falhou" };
const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)} GB` : `${(n / 1e6).toFixed(1)} MB`);
const sel = "h-9 w-full rounded-md border bg-white px-2 text-sm";

function StepIcon({ state }: { state: string }) {
  if (state === "done") return <CheckCircle2 size={14} className="text-green-600" aria-hidden />;
  if (state === "running") return <Loader2 size={14} className="animate-spin text-blue-600" aria-hidden />;
  if (state === "failed") return <XCircle size={14} className="text-red-600" aria-hidden />;
  return <CircleDashed size={14} className="text-slate-400" aria-hidden />;
}

export function BackupSection() {
  const [ov, setOv] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [run, setRun] = useState<BackupRun | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cfg, setCfg] = useState<BackupConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [cfgErrors, setCfgErrors] = useState<Record<string, string>>({});
  const dirty = useRef(false);
  const watching = useRef<string | null>(null);

  const load = useCallback(async () => {
    const r = await apiFetch<Overview>("/api/backup");
    if (!r.ok) { setLoadError(r.error); return; }
    setLoadError(null); setOv(r.data);
    if (!dirty.current) setCfg(r.data.config);
    const a = r.data.active;
    if (a) { watching.current = a.id; setRun(a); }
    else if (watching.current) { // acompanhava uma execucao que terminou
      const fin = await apiFetch<BackupRun>(`/api/backup/runs/${watching.current}`);
      if (fin.ok) { setRun(fin.data); if (fin.data.state === "completed") toast.success("Backup concluído e validado."); else if (fin.data.state === "failed") toast.error(`Backup falhou: ${fin.data.error ?? "erro desconhecido"}`); }
      watching.current = null;
    }
  }, []);

  const active = !!ov?.active;
  useEffect(() => {
    const first = setTimeout(() => void load(), 0); // primeira carga fora do corpo do efeito
    const t = setInterval(() => void load(), active ? 2500 : 15000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load, active]);

  const start = async () => {
    setStarting(true);
    const r = await apiFetch<BackupRun>("/api/backup", { method: "POST" });
    setStarting(false); setConfirm(false);
    if (r.ok) { watching.current = r.data.id; setRun(r.data); toast.success("Backup solicitado."); void load(); }
    else { toast.error(r.error); void load(); }
  };

  const save = async () => {
    if (!cfg) return;
    setSaving(true); setCfgErrors({});
    const r = await apiFetch<Overview>("/api/backup", { method: "PUT", json: cfg });
    setSaving(false);
    if (r.ok) { dirty.current = false; setOv(r.data); setCfg(r.data.config); toast.success("Configurações de backup salvas. O worker já as utiliza."); }
    else { setCfgErrors(r.fieldErrors ?? {}); toast.error(r.error); }
  };
  const edit = (patch: Partial<BackupConfig>) => { dirty.current = true; setCfg((c) => (c ? { ...c, ...patch } : c)); };
  const editRet = (k: keyof BackupConfig["retention"], v: string) => edit({ retention: { ...cfg!.retention, [k]: Number(v) } });

  if (loadError && !ov) return <section className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800" role="alert">Não foi possível carregar o estado do backup: {loadError}</section>;
  if (!ov || !cfg) return <section className="rounded-xl border bg-white p-5 text-sm text-muted-foreground" aria-busy="true">Carregando backup e recuperação...</section>;
  const online = ov.service.online;
  const err = (k: string) => cfgErrors[k] && <p className="mt-1 text-xs text-red-700">{cfgErrors[k]}</p>;

  return (
    <section className="space-y-5 rounded-xl border bg-white p-5" aria-labelledby="backup-title" data-testid="backup-section">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="backup-title" className="text-lg font-semibold">Backup e recuperação</h2>
        <Button onClick={() => setConfirm(true)} disabled={!online || active || starting} data-testid="backup-now"><HardDriveDownload size={16} aria-hidden /> Gerar backup agora</Button>
      </div>

      {ov.alerts.map((a) => <p key={a} role="alert" className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="backup-alert"><AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />{a}</p>)}

      <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3" data-testid="backup-status">
        <div><dt className="text-muted-foreground">Serviço de backup</dt><dd className="font-medium" data-testid="service-state">{online ? (ov.service.services?.ok ? "Ativo" : "Ativo, com serviço indisponível") : "Indisponível"}</dd></div>
        <div><dt className="text-muted-foreground">Último backup válido</dt><dd className="font-medium">{ov.lastValid?.finishedAt ? `${formatDateTimeBR(ov.lastValid.finishedAt)} (${mb(ov.lastValid.size)})` : "Nenhum"}</dd></div>
        <div><dt className="text-muted-foreground">Última tentativa</dt><dd className="font-medium">{ov.lastRun?.finishedAt ? `${formatDateTimeBR(ov.lastRun.finishedAt)} · ${STATE_LABEL[ov.lastRun.state]}` : "Nenhuma"}</dd></div>
        <div><dt className="text-muted-foreground">Próxima execução automática</dt><dd className="font-medium">{!ov.config.enabled ? "Automático desativado" : ov.nextRunAt ? formatDateTimeBR(ov.nextRunAt) : "Indisponível"}</dd></div>
        <div><dt className="text-muted-foreground">Espaço livre no destino</dt><dd className="font-medium">{ov.disk ? mb(ov.disk.freeBytes) : "Não mensurável"}</dd></div>
        <div><dt className="text-muted-foreground">Destino</dt><dd className="font-medium">Pasta local do Windows (definida no host)</dd></div>
      </dl>

      {run && (
        <div className="rounded-lg border bg-slate-50 p-3 text-sm" data-testid="backup-run">
          <p className="font-medium">Execução atual: <span data-testid="run-state">{STATE_LABEL[run.state]}</span>{run.error && <span className="text-red-700"> — {run.error}</span>}</p>
          {run.steps.length > 0 && <ol className="mt-2 space-y-1">{run.steps.map((s) => <li key={s.key} className="flex items-center gap-2"><StepIcon state={s.state} />{s.label}</li>)}</ol>}
        </div>
      )}

      <div className="space-y-3 border-t pt-4" data-testid="backup-config">
        <h3 className="font-semibold">Agendamento e retenção</h3>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cfg.enabled} onChange={(e) => edit({ enabled: e.target.checked })} /> Backup automático ativado</label>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium">Frequência<select className={`${sel} mt-1`} value={cfg.frequency} onChange={(e) => edit({ frequency: e.target.value as BackupConfig["frequency"] })}>{FREQUENCIES.map((f) => <option key={f} value={f}>{FREQUENCY_LABEL[f]}</option>)}</select>{err("frequency")}</label>
          <label className="text-sm font-medium">Horário<Input type="time" className="mt-1" value={cfg.time} onChange={(e) => edit({ time: e.target.value })} />{err("time")}</label>
          {cfg.frequency === "weekly" && <label className="text-sm font-medium">Dia da semana<select className={`${sel} mt-1`} value={cfg.weekday} onChange={(e) => edit({ weekday: Number(e.target.value) })}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>}
          <label className="text-sm font-medium">Fuso horário<Input className="mt-1" value={cfg.timezone} onChange={(e) => edit({ timezone: e.target.value })} />{err("timezone")}</label>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {(["daily", "weekly", "monthly"] as const).map((k) => <label key={k} className="text-sm font-medium">Reter {CATEGORY_LABEL[k].toLowerCase()}s<Input type="number" min={1} className="mt-1" value={cfg.retention[k]} onChange={(e) => editRet(k, e.target.value)} />{err(`retention.${k}`)}</label>)}
        </div>
        <p className="text-xs text-muted-foreground">Semanal: a primeira cópia automática válida de cada semana (seg–dom). Mensal: a primeira de cada mês. Backups manuais nunca são apagados automaticamente. Se o computador estiver desligado no horário, uma cópia de recuperação é feita quando o serviço voltar (apenas uma, e somente se o automático estiver ativado).</p>
        <Button onClick={save} disabled={saving} data-testid="backup-save">{saving ? "Salvando..." : "Salvar configurações"}</Button>
      </div>

      <div className="space-y-2 border-t pt-4">
        <h3 className="font-semibold">Backups disponíveis</h3>
        {ov.files.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum backup ainda.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm" data-testid="backup-files">
            <thead><tr className="border-b text-left text-muted-foreground"><th className="py-1 pr-3">Arquivo</th><th className="pr-3">Tipo</th><th className="pr-3">Data e hora</th><th className="pr-3">Tamanho</th><th className="pr-3">Validação</th><th>Download</th></tr></thead>
            <tbody>{ov.files.map((f: BackupFile) => (
              <tr key={f.category + f.name} className="border-b last:border-0" data-testid="backup-file">
                <td className="max-w-64 truncate py-1.5 pr-3" title={f.name}>{f.name}</td><td className="pr-3">{CATEGORY_LABEL[f.category]}</td>
                <td className="pr-3">{f.finishedAt ? formatDateTimeBR(f.finishedAt) : "—"}</td><td className="pr-3">{mb(f.size)}</td>
                <td className="pr-3">{f.valid ? <span className="text-green-700">Válido</span> : <span className="text-red-700">Não validado</span>}</td>
                <td>{f.valid ? <a className="inline-flex items-center gap-1 text-blue-700 hover:underline" href={`/api/backup/files/${f.name}/download`} download><Download size={14} aria-hidden />Baixar</a> : "—"}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>

      <div className="space-y-2 rounded-lg border bg-slate-50 p-3 text-sm" data-testid="restore-help">
        <h3 className="font-semibold">Como restaurar (procedimento local)</h3>
        <p>A restauração <strong>não é feita por botão</strong>, pois substitui os dados atuais. Use o PowerShell na pasta do projeto:</p>
        <pre className="overflow-x-auto rounded bg-white p-2 text-xs">{`# 1) Teste seguro, em banco temporário isolado (não altera o sistema):
powershell -ExecutionPolicy Bypass -File scripts\\windows\\restore.ps1 -Arquivo NOME_DO_BACKUP.tar.gz -Testar

# 2) Restauração real (pede confirmação, cria backup de segurança antes):
powershell -ExecutionPolicy Bypass -File scripts\\windows\\restore.ps1 -Arquivo NOME_DO_BACKUP.tar.gz`}</pre>
        <p className="text-muted-foreground">Alterações posteriores à data do backup serão perdidas. Um backup só é considerado confiável depois de um teste de restauração bem-sucedido.</p>
        <p className="text-muted-foreground"><strong>Proteção:</strong> backups ficam na mesma máquina; copie a pasta de backups periodicamente para um HD/SSD externo separado. Recomenda-se criptografar o disco ou a pasta (ex.: BitLocker). A criptografia dos arquivos ainda não está implementada e deve ser definida antes do uso com dados reais.</p>
      </div>

      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Gerar backup agora?" pending={starting} confirmLabel="Gerar backup" onConfirm={start}
        description="Durante a captura (normalmente alguns segundos) as alterações no sistema ficam temporariamente bloqueadas para garantir um backup consistente. O processo roda em segundo plano." />
    </section>
  );
}
