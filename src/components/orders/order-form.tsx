// Formulário de criar/editar venda. Na criação, registra a venda e depois envia as imagens uma a uma; se algum envio falhar,
// mostra 'Tentar novamente' sem criar a venda de novo.
"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eraser, RotateCw, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Alert } from "@/components/auth/auth-card";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { UnsavedChangesDialog } from "@/components/common/unsaved-changes-dialog";
import { FormInput, FormTextarea } from "@/components/forms/fields";
import { ImageUploader } from "@/components/images/image-uploader";
import { uploadOne, type QueueItem } from "@/components/images/upload-queue";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/client-api";
import { formatBRL, formatDateBR } from "@/lib/format";
import { orderFormSchema, type OrderFormInput, type OrderFormOutput } from "@/modules/orders/schemas";
import type { OrderDTO } from "@/modules/orders/service";
import { MoneyField } from "./money-field";

const todaySP = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const emptyValues = (): OrderFormInput => ({ productName: "", buyerName: "", salePrice: "", saleDate: todaySP(), description: "", makerworldUrl: "", notes: "" });

type Phase = "form" | "uploading" | "partial";

export function OrderForm({ mode, order }: { mode: "create" | "edit"; order?: OrderDTO }) {
  const router = useRouter();
  const initial: OrderFormInput = order
    ? { productName: order.productName, buyerName: order.buyerName, salePrice: order.salePrice, saleDate: order.saleDate, description: order.description ?? "", makerworldUrl: order.makerworldUrl ?? "", notes: order.notes ?? "" }
    : emptyValues();
  const { register, control, handleSubmit, reset, setError, formState: { errors, isDirty } } = useForm<OrderFormInput, unknown, OrderFormOutput>({ resolver: zodResolver(orderFormSchema), defaultValues: initial });

  const [review, setReview] = useState<OrderFormOutput | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [banner, setBanner] = useState<string>();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [phase, setPhase] = useState<Phase>("form");
  const attemptId = useRef(crypto.randomUUID()); // mesmo id em reenvios: nunca cria venda duplicada
  const createdId = useRef<string | null>(null); // venda ja criada: novas tentativas so reenviam imagens
  const queueRef = useRef<QueueItem[]>([]);
  useEffect(() => { queueRef.current = queue; }, [queue]);

  const listHref = order?.status === "COMPLETED" ? "/admin/vendas/concluidas" : "/admin/vendas/a-fazer";
  const locked = phase !== "form";
  const failed = queue.filter((q) => q.status === "error");

  useEffect(() => {
    if ((!isDirty && queue.length === 0 && phase === "form") || done) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [isDirty, done, queue.length, phase]);

  const patchItem = (key: string, p: Partial<QueueItem>) => setQueue((q) => q.map((i) => (i.key === key ? { ...i, ...p } : i)));

  /** Envia (ou reenvia) somente os arquivos pendentes/com falha; a principal escolhida vai primeiro. */
  const runUploads = async (orderId: string) => {
    setPhase("uploading");
    const todo = queueRef.current.filter((i) => i.status !== "done").sort((a, b) => Number(b.wantsPrimary) - Number(a.wantsPrimary));
    let left = 0; // contagem local: o estado do React pode estar defasado dentro do laco
    for (const item of todo) {
      patchItem(item.key, { status: "uploading", error: undefined });
      const r = await uploadOne(orderId, item);
      if (!r.ok) { left++; patchItem(item.key, { status: "error", error: r.error }); continue; }
      patchItem(item.key, { status: "done" });
      if (item.wantsPrimary && !r.image.isPrimary) await apiFetch(`/api/orders/${orderId}/images/${r.image.id}/primary`, { method: "PATCH" });
    }
    if (left === 0) { setDone(true); toast.success("Venda registrada com todas as imagens."); router.push(`/admin/vendas/${orderId}`); return; }
    setPhase("partial");
    setBanner(undefined);
  };

  const submit = async () => {
    if (!review || saving) return;
    setSaving(true); setBanner(undefined);
    if (mode === "edit") {
      const r = await apiFetch<OrderDTO>(`/api/orders/${order!.id}`, { method: "PATCH", json: review });
      setSaving(false);
      if (r.ok) { setDone(true); setReview(null); toast.success("Venda atualizada."); router.push(`/admin/vendas/${r.data.id}`); return; }
      return fail(r);
    }
    const r = await apiFetch<OrderDTO>("/api/orders", { method: "POST", json: { id: attemptId.current, ...review } });
    setSaving(false);
    if (!r.ok) return fail(r);
    createdId.current = r.data.id;
    setReview(null);
    if (queue.length === 0) { setDone(true); toast.success("Venda registrada."); router.push(`/admin/vendas/${r.data.id}`); return; }
    await runUploads(r.data.id);
  };

  function fail(r: Extract<Awaited<ReturnType<typeof apiFetch>>, { ok: false }>) {
    setReview(null);
    if (r.fieldErrors) for (const [k, m] of Object.entries(r.fieldErrors)) if (k in initial) setError(k as keyof OrderFormInput, { message: m });
    setBanner(r.status === 409 && r.code === "ORDER_CANCELLED" ? r.error : r.fieldErrors ? "Corrija os campos indicados." : r.error);
  }

  const clear = () => { queue.forEach((q) => URL.revokeObjectURL(q.previewUrl)); setQueue([]); reset(emptyValues()); setResetKey((k) => k + 1); setBanner(undefined); attemptId.current = crypto.randomUUID(); };
  const dirty = isDirty || queue.length > 0;
  const cancel = () => (dirty && !done ? setConfirmDiscard(true) : router.push(order ? `/admin/vendas/${order.id}` : listHref));
  const goDetails = () => { setDone(true); router.push(`/admin/vendas/${createdId.current}`); };

  return (
    <form onSubmit={handleSubmit((v) => setReview(v))} noValidate className="max-w-3xl space-y-5 rounded-xl border bg-white p-5">
      {banner && <Alert kind="error">{banner}</Alert>}

      {phase === "partial" && (
        <div role="alert" className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p><strong>A venda foi registrada, mas {failed.length} {failed.length === 1 ? "imagem não foi enviada" : "imagens não foram enviadas"}.</strong> A venda não será criada de novo ao tentar outra vez.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void runUploads(createdId.current!)}><RotateCw size={16} aria-hidden /> Tentar novamente ({failed.length})</Button>
            <Button type="button" variant="outline" onClick={goDetails}>Concluir sem os arquivos com falha</Button>
          </div>
        </div>
      )}

      <fieldset disabled={locked} className="min-w-0 space-y-5 border-0 p-0">
        <div className="grid gap-5 sm:grid-cols-2">
          <FormInput id="productName" label="Nome do produto" required maxLength={150} autoComplete="off" error={errors.productName?.message} {...register("productName")} />
          <FormInput id="buyerName" label="Nome do comprador" required maxLength={150} autoComplete="off" error={errors.buyerName?.message} {...register("buyerName")} />
          <Controller control={control} name="salePrice" render={({ field }) => (
            <MoneyField key={resetKey} id="salePrice" label="Valor da venda (R$)" required value={field.value} onChange={field.onChange} error={errors.salePrice?.message} />
          )} />
          <FormInput id="saleDate" label="Data da venda" type="date" required error={errors.saleDate?.message} hint="Exibida como DD/MM/AAAA." {...register("saleDate")} />
        </div>
        <FormTextarea id="description" label="Descrição" rows={3} maxLength={2000} error={errors.description?.message} {...register("description")} />
        <FormInput id="makerworldUrl" label="Link do modelo no MakerWorld" type="text" inputMode="url" maxLength={500} autoComplete="off" placeholder="https://makerworld.com/pt/models/..."
          hint="Opcional. Cole o endereço da página do modelo em makerworld.com." error={errors.makerworldUrl?.message} {...register("makerworldUrl")} />
        <FormTextarea id="notes" label="Observações" rows={3} maxLength={2000} error={errors.notes?.message} {...register("notes")} />
      </fieldset>

      {mode === "create" && (
        <ImageUploader items={queue} onChange={setQueue} locked={phase === "uploading"} onRetry={phase === "partial" ? (key) => { const it = queue.find((q) => q.key === key); if (it) { patchItem(key, { status: "queued" }); void runUploads(createdId.current!); } } : undefined} />
      )}

      {mode === "create" && <p className="text-xs text-muted-foreground">Status inicial: <strong>A fazer</strong> (definido automaticamente). O valor é o preço combinado externamente, não um pagamento.</p>}
      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button type="submit" disabled={saving || locked}><Save size={16} aria-hidden /> {saving || phase === "uploading" ? "Salvando..." : mode === "create" ? "Revisar e registrar" : "Revisar e salvar"}</Button>
        {mode === "create" && <Button type="button" variant="outline" onClick={clear} disabled={saving || locked}><Eraser size={16} aria-hidden /> Limpar</Button>}
        <Button type="button" variant="ghost" onClick={cancel} disabled={saving || phase !== "form"}>Cancelar</Button>
      </div>

      <ConfirmDialog open={!!review} onOpenChange={(o) => !o && !saving && setReview(null)} title="Revisar venda" confirmLabel={mode === "create" ? "Confirmar e registrar" : "Confirmar e salvar"}
        cancelLabel="Voltar e editar" pending={saving} onConfirm={submit} description="Confira os dados antes de salvar.">
        {review && (
          <dl className="divide-y rounded-lg border text-sm">
            {([["Produto", review.productName], ["Comprador", review.buyerName], ["Valor", formatBRL(review.salePrice)], ["Data da venda", formatDateBR(review.saleDate)],
              ["Descrição", review.description ?? "—"], ["MakerWorld", review.makerworldUrl ?? "—"], ["Observações", review.notes ?? "—"], ...(mode === "create" ? [["Imagens", queue.length ? `${queue.length} ${queue.length === 1 ? "arquivo" : "arquivos"}` : "Nenhuma"] as [string, string]] : [])] as [string, string][]).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-3 py-2"><dt className="text-muted-foreground">{k}</dt><dd className="break-words text-right font-medium">{v}</dd></div>
            ))}
          </dl>
        )}
      </ConfirmDialog>
      <UnsavedChangesDialog open={confirmDiscard} onOpenChange={setConfirmDiscard} onDiscard={() => router.push(order ? `/admin/vendas/${order.id}` : listHref)} />
    </form>
  );
}
