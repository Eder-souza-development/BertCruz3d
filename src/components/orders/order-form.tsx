"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eraser, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Alert } from "@/components/auth/auth-card";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { UnsavedChangesDialog } from "@/components/common/unsaved-changes-dialog";
import { FormInput, FormTextarea } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/client-api";
import { formatBRL, formatDateBR } from "@/lib/format";
import { orderFormSchema, type OrderFormInput, type OrderFormOutput } from "@/modules/orders/schemas";
import type { OrderDTO } from "@/modules/orders/service";
import { MoneyField } from "./money-field";

const todaySP = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const emptyValues = (): OrderFormInput => ({ productName: "", buyerName: "", salePrice: "", saleDate: todaySP(), description: "", notes: "" });

export function OrderForm({ mode, order }: { mode: "create" | "edit"; order?: OrderDTO }) {
  const router = useRouter();
  const initial: OrderFormInput = order
    ? { productName: order.productName, buyerName: order.buyerName, salePrice: order.salePrice, saleDate: order.saleDate, description: order.description ?? "", notes: order.notes ?? "" }
    : emptyValues();
  const { register, control, handleSubmit, reset, setError, formState: { errors, isDirty } } = useForm<OrderFormInput, unknown, OrderFormOutput>({ resolver: zodResolver(orderFormSchema), defaultValues: initial });

  const [review, setReview] = useState<OrderFormOutput | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [banner, setBanner] = useState<string>();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const attemptId = useRef(crypto.randomUUID()); // mesmo id em reenvios: nunca cria venda duplicada

  const listHref = order?.status === "COMPLETED" ? "/admin/vendas/concluidas" : "/admin/vendas/a-fazer";

  useEffect(() => {
    if (!isDirty || done) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [isDirty, done]);

  const submit = async () => {
    if (!review || saving) return;
    setSaving(true); setBanner(undefined);
    const r = mode === "create"
      ? await apiFetch<OrderDTO>("/api/orders", { method: "POST", json: { id: attemptId.current, ...review } })
      : await apiFetch<OrderDTO>(`/api/orders/${order!.id}`, { method: "PATCH", json: review });
    setSaving(false);
    if (r.ok) {
      setDone(true); setReview(null);
      toast.success(mode === "create" ? "Venda registrada." : "Venda atualizada.");
      router.push(`/admin/vendas/${r.data.id}`);
      return;
    }
    setReview(null);
    if (r.fieldErrors) for (const [k, m] of Object.entries(r.fieldErrors)) if (k in initial) setError(k as keyof OrderFormInput, { message: m });
    setBanner(r.status === 409 && r.code === "ORDER_CANCELLED" ? r.error : r.fieldErrors ? "Corrija os campos indicados." : r.error);
  };

  const clear = () => { reset(emptyValues()); setResetKey((k) => k + 1); setBanner(undefined); attemptId.current = crypto.randomUUID(); };
  const cancel = () => (isDirty && !done ? setConfirmDiscard(true) : router.push(order ? `/admin/vendas/${order.id}` : listHref));

  return (
    <form onSubmit={handleSubmit((v) => setReview(v))} noValidate className="max-w-3xl space-y-5 rounded-xl border bg-white p-5">
      {banner && <Alert kind="error">{banner}</Alert>}
      <div className="grid gap-5 sm:grid-cols-2">
        <FormInput id="productName" label="Nome do produto" required maxLength={150} autoComplete="off" error={errors.productName?.message} {...register("productName")} />
        <FormInput id="buyerName" label="Nome do comprador" required maxLength={150} autoComplete="off" error={errors.buyerName?.message} {...register("buyerName")} />
        <Controller control={control} name="salePrice" render={({ field }) => (
          <MoneyField key={resetKey} id="salePrice" label="Valor da venda (R$)" required value={field.value} onChange={field.onChange} error={errors.salePrice?.message} />
        )} />
        <FormInput id="saleDate" label="Data da venda" type="date" required error={errors.saleDate?.message} hint="Exibida como DD/MM/AAAA." {...register("saleDate")} />
      </div>
      <FormTextarea id="description" label="Descrição" rows={3} maxLength={2000} error={errors.description?.message} {...register("description")} />
      <FormTextarea id="notes" label="Observações" rows={3} maxLength={2000} error={errors.notes?.message} {...register("notes")} />
      {mode === "create" && <p className="text-xs text-muted-foreground">Status inicial: <strong>A fazer</strong> (definido automaticamente). O valor é o preço combinado externamente, não um pagamento.</p>}
      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button type="submit" disabled={saving}><Save size={16} aria-hidden /> {mode === "create" ? "Revisar e registrar" : "Revisar e salvar"}</Button>
        {mode === "create" && <Button type="button" variant="outline" onClick={clear} disabled={saving}><Eraser size={16} aria-hidden /> Limpar</Button>}
        <Button type="button" variant="ghost" onClick={cancel} disabled={saving}>Cancelar</Button>
      </div>

      <ConfirmDialog open={!!review} onOpenChange={(o) => !o && !saving && setReview(null)} title="Revisar venda" confirmLabel={mode === "create" ? "Confirmar e registrar" : "Confirmar e salvar"}
        cancelLabel="Voltar e editar" pending={saving} onConfirm={submit}
        description="Confira os dados antes de salvar.">
        {review && (
          <dl className="divide-y rounded-lg border text-sm">
            {([["Produto", review.productName], ["Comprador", review.buyerName], ["Valor", formatBRL(review.salePrice)], ["Data da venda", formatDateBR(review.saleDate)],
              ["Descrição", review.description ?? "—"], ["Observações", review.notes ?? "—"]] as [string, string][]).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-3 py-2"><dt className="text-muted-foreground">{k}</dt><dd className="break-words text-right font-medium">{v}</dd></div>
            ))}
          </dl>
        )}
      </ConfirmDialog>
      <UnsavedChangesDialog open={confirmDiscard} onOpenChange={setConfirmDiscard} onDiscard={() => router.push(order ? `/admin/vendas/${order.id}` : listHref)} />
    </form>
  );
}
