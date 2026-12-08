// Formulário "SEO e Marketing": identidade, contato, localização e Google. Tudo é opcional; vazio = valor automático.
"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Save } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Alert } from "@/components/auth/auth-card";
import { FormInput, FormTextarea } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/client-api";
import { formatDateTimeBR } from "@/lib/format";
import { siteSettingsSchema, type SiteSettingsFormInput } from "@/modules/site/schemas";
import type { SiteSettingsDTO } from "@/modules/site/service";

const FIELDS = ["companyName", "siteTitle", "siteDescription", "whatsapp", "email", "instagram", "facebookUrl", "city", "state", "serviceRegion", "businessHours", "googleBusinessUrl", "googleSiteVerification", "ga4MeasurementId"] as const;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-white p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-5 grid max-w-3xl gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function SiteSettingsForm({ initial, siteUrl, indexable }: { initial: SiteSettingsDTO; siteUrl: string; indexable: boolean }) {
  const values = (d: SiteSettingsDTO): SiteSettingsFormInput => Object.fromEntries(FIELDS.map((k) => [k, d[k] ?? ""])) as SiteSettingsFormInput;
  const { register, handleSubmit, reset, setError, formState: { errors, isDirty } } = useForm<SiteSettingsFormInput>({ resolver: zodResolver(siteSettingsSchema), defaultValues: values(initial) });
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string>();
  const [updatedAt, setUpdatedAt] = useState(initial.updatedAt);
  const err = (k: keyof SiteSettingsFormInput) => errors[k]?.message as string | undefined;

  const save = async (v: SiteSettingsFormInput) => {
    setSaving(true); setBanner(undefined);
    const r = await apiFetch<SiteSettingsDTO>("/api/settings/site", { method: "PATCH", json: v });
    setSaving(false);
    if (r.ok) { reset(values(r.data)); setUpdatedAt(r.data.updatedAt); toast.success("Configurações salvas. A Home já foi atualizada."); return; }
    if (r.fieldErrors) for (const [k, m] of Object.entries(r.fieldErrors)) if ((FIELDS as readonly string[]).includes(k)) setError(k as keyof SiteSettingsFormInput, { message: m });
    setBanner(r.fieldErrors ? "Corrija os campos indicados." : r.error);
  };

  return (
    <form onSubmit={handleSubmit(save)} noValidate className="space-y-6">
      {banner && <Alert kind="error">{banner}</Alert>}

      <section className="rounded-xl border bg-white p-5 text-sm">
        <h2 className="text-lg font-semibold">Endereço oficial do site</h2>
        <p className="mt-2"><strong data-testid="site-url">{siteUrl}</strong></p>
        <p className="mt-1 text-muted-foreground">
          {indexable
            ? "Endereço de produção: o Google pode rastrear e indexar a Home."
            : "Este endereço não é de produção (localhost, IP ou sem HTTPS): o robots.txt bloqueia o rastreamento e o sitemap fica vazio. Isso é intencional."}
          {" "}O endereço vem do arquivo de configuração do servidor (<code>NEXT_PUBLIC_APP_URL</code>) e não é alterado por aqui.
        </p>
      </section>

      <Section title="Identidade" hint="Aparecem nos resultados do Google e nas prévias de compartilhamento. Em branco, usa o texto padrão.">
        <FormInput id="companyName" label="Nome da empresa / marca" maxLength={150} error={err("companyName")} {...register("companyName")} />
        <FormInput id="siteTitle" label="Título do site (Google)" maxLength={70} hint="Ideal: até 60 caracteres." error={err("siteTitle")} {...register("siteTitle")} />
        <div className="sm:col-span-2"><FormTextarea id="siteDescription" label="Descrição do site (Google)" rows={3} maxLength={300} hint="Ideal: entre 120 e 160 caracteres, descrevendo o que a empresa faz." error={err("siteDescription")} {...register("siteDescription")} /></div>
      </Section>

      <Section title="Contato" hint="Aparecem na seção Contato da Home e nos dados estruturados (Google). Preencha só o que for público e real.">
        <FormInput id="whatsapp" label="WhatsApp comercial" inputMode="tel" placeholder="(11) 99999-9999" maxLength={40} error={err("whatsapp")} {...register("whatsapp")} />
        <FormInput id="email" label="E-mail comercial" type="text" inputMode="email" maxLength={150} error={err("email")} {...register("email")} />
        <FormInput id="instagram" label="Instagram (usuário)" placeholder="bertcruz3d" maxLength={120} error={err("instagram")} {...register("instagram")} />
        <FormInput id="facebookUrl" label="Facebook (link)" inputMode="url" placeholder="https://facebook.com/..." maxLength={600} error={err("facebookUrl")} {...register("facebookUrl")} />
      </Section>

      <Section title="Localização e atendimento" hint="Ajuda nas buscas por região. Não informe endereço residencial sem autorização.">
        <FormInput id="city" label="Cidade" maxLength={100} error={err("city")} {...register("city")} />
        <FormInput id="state" label="Estado (UF)" placeholder="SP" maxLength={2} error={err("state")} {...register("state")} />
        <FormInput id="serviceRegion" label="Região de atendimento" maxLength={200} placeholder="Ex.: Grande São Paulo e envio para todo o Brasil" error={err("serviceRegion")} {...register("serviceRegion")} />
        <FormInput id="businessHours" label="Horário de atendimento" maxLength={200} placeholder="Ex.: Segunda a sexta, 9h às 18h" error={err("businessHours")} {...register("businessHours")} />
        <div className="sm:col-span-2"><FormInput id="googleBusinessUrl" label="Perfil da Empresa no Google (link)" inputMode="url" maxLength={600} hint="Só se já existir e você for o responsável." error={err("googleBusinessUrl")} {...register("googleBusinessUrl")} /></div>
      </Section>

      <Section title="Google" hint="Veja o passo a passo em docs/SEO-GOOGLE.md. O Google Analytics só é carregado se houver ID e o visitante aceitar o aviso de cookies.">
        <FormInput id="googleSiteVerification" label="Código de verificação do Search Console" maxLength={400} hint="Cole só o código (o valor de content=...). Também aceita a meta tag inteira." error={err("googleSiteVerification")} {...register("googleSiteVerification")} />
        <FormInput id="ga4MeasurementId" label="ID de medição do Google Analytics 4" placeholder="G-XXXXXXXXXX" maxLength={40} error={err("ga4MeasurementId")} {...register("ga4MeasurementId")} />
      </Section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving || !isDirty}><Save size={16} aria-hidden /> {saving ? "Salvando..." : "Salvar"}</Button>
        <p className="text-xs text-muted-foreground">{updatedAt ? `Última alteração em ${formatDateTimeBR(updatedAt)}.` : "Ainda não configurado: o site usa os textos padrão."}</p>
      </div>
    </form>
  );
}
