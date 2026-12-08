// Home pública da BertCruz3D (única página sem login). Textos padrão em src/config/site.ts; contatos, título/descrição do Google
// e códigos do Google vêm do painel (SEO e Marketing) e, se vazios, dos padrões. Gera metadados e dados estruturados para o Google.
import { Box, Clock, Layers, Mail, MapPin, MessageCircle, Printer, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { CookiePreferences, GoogleAnalytics } from "@/components/analytics/google-analytics";
import { Brand } from "@/components/layout/brand";
import { SITE } from "@/config/site";
import { buildJsonLd, formatWhatsapp, jsonLdString, whatsappUrl } from "@/lib/seo";
import { getPublicSite } from "@/modules/site/public";

// Dinâmica: lê as configurações do painel a cada visita (consulta de uma linha) e o endereço do servidor em tempo de execução.
export const dynamic = "force-dynamic";

const FEATURES = [
  { icon: Printer, title: "Impressão sob medida", text: "Peças feitas conforme a sua necessidade." },
  { icon: Layers, title: "Acabamento cuidadoso", text: "Atenção aos detalhes de cada camada." },
  { icon: Sparkles, title: "Ideias em objetos", text: "Do conceito à peça pronta." },
];

export async function generateMetadata(): Promise<Metadata> {
  const s = await getPublicSite();
  const logo = { url: s.logoUrl, width: 512, height: 512, alt: `Logotipo ${s.name}: ${SITE.tagline}` };
  return {
    title: { absolute: s.title },
    description: s.description,
    alternates: { canonical: `${s.url}/` },
    // Em produção a Home é indexável; em localhost/IP/http fica noindex (e o robots.txt bloqueia).
    robots: s.indexable ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: { type: "website", locale: "pt_BR", url: `${s.url}/`, siteName: s.name, title: s.title, description: s.description, images: [logo] },
    twitter: { card: "summary", title: s.title, description: s.description, images: [s.logoUrl] },
    verification: s.googleSiteVerification ? { google: s.googleSiteVerification } : undefined,
  };
}

export default async function Home() {
  const s = await getPublicSite();
  const hasContact = Boolean(s.whatsapp || s.email || s.instagram || s.facebookUrl || s.city || s.businessHours || s.serviceRegion);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(buildJsonLd(s)) }} />
      <header className="sticky top-0 z-10 border-b bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Brand className="text-lg" />
          <nav aria-label="Seções" className="hidden gap-6 text-sm font-medium text-slate-600 sm:flex">
            <a href="#sobre" className="hover:text-foreground">Sobre</a>
            <a href="#trabalhos" className="hover:text-foreground">Trabalhos</a>
            <a href="#contato" className="hover:text-foreground">Contato</a>
          </nav>
        </div>
      </header>

      <main>
        <section className="bg-[var(--brand-navy)] text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 md:grid-cols-2 md:py-28">
            <div>
              <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-[var(--brand-cyan)]">{s.name} · Impressão 3D personalizada</p>
              <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">{SITE.tagline}</h1>
              <p className="mt-5 max-w-xl text-lg text-slate-300">Peças e objetos criados camada por camada, do jeito que você imaginou.</p>
              <a href="#contato" data-track="cta_contato" className="mt-8 inline-block rounded-lg bg-[var(--brand-cyan)] px-6 py-3 font-semibold text-[var(--brand-navy)] transition hover:brightness-110">Fale com a gente</a>
            </div>
            <div className="mx-auto w-full max-w-sm overflow-hidden rounded-3xl border border-white/10">
              {/* LCP da página: prioridade, tamanho explícito (sem salto de layout) e entrega em WebP/AVIF pelo otimizador do Next. */}
              <Image src="/logo.png" alt={`Logotipo ${s.name}: ${SITE.tagline}`} width={512} height={512} priority sizes="(min-width: 768px) 384px, 90vw" className="h-auto w-full" />
            </div>
          </div>
        </section>

        <section id="sobre" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
          <h2 className="text-3xl font-bold tracking-tight">Sobre nós</h2>
          <p className="mt-4 max-w-3xl text-lg text-slate-600">{SITE.about}</p>
          <ul className="mt-10 grid gap-6 sm:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-2xl border bg-white p-6">
                <Icon className="text-[var(--brand-accent)]" aria-hidden />
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="trabalhos" className="scroll-mt-20 bg-white py-16">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-3xl font-bold tracking-tight">Nossos trabalhos</h2>
            {SITE.gallery.length ? (
              <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3">
                {SITE.gallery.map((g) => (
                  <li key={g.src} className="relative aspect-square overflow-hidden rounded-2xl border bg-slate-100">
                    <Image src={g.src} alt={g.alt} fill sizes="(min-width: 768px) 33vw, 50vw" loading="lazy" className="object-cover" />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="flex aspect-square items-center justify-center rounded-2xl border border-dashed bg-slate-50 text-sm text-slate-400">
                    <span className="flex flex-col items-center gap-2"><Box aria-hidden />Foto em breve</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section id="contato" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
          <h2 className="text-3xl font-bold tracking-tight">Contato</h2>
          {hasContact ? (
            <ul className="mt-6 space-y-3 text-slate-700">
              {s.whatsapp && <li className="flex items-center gap-3"><MessageCircle size={18} aria-hidden className="text-green-600" />WhatsApp: <a className="font-medium hover:underline" data-track="whatsapp_click" href={whatsappUrl(s.whatsapp)} target="_blank" rel="noopener noreferrer">{formatWhatsapp(s.whatsapp)}</a></li>}
              {s.email && <li className="flex items-center gap-3"><Mail size={18} aria-hidden className="text-[var(--brand-accent)]" /><a className="hover:underline" data-track="email_click" href={`mailto:${s.email}`}>{s.email}</a></li>}
              {s.instagram && <li className="flex items-center gap-3"><Sparkles size={18} aria-hidden className="text-[var(--brand-accent)]" />Instagram: <a className="hover:underline" data-track="instagram_click" href={`https://www.instagram.com/${s.instagram}/`} target="_blank" rel="noopener noreferrer">@{s.instagram}</a></li>}
              {s.facebookUrl && <li className="flex items-center gap-3"><Sparkles size={18} aria-hidden className="text-[var(--brand-accent)]" />Facebook: <a className="hover:underline" data-track="facebook_click" href={s.facebookUrl} target="_blank" rel="noopener noreferrer">{s.name}</a></li>}
              {(s.city || s.serviceRegion) && <li className="flex items-center gap-3"><MapPin size={18} aria-hidden className="text-slate-500" />{[s.city && s.state ? `${s.city} - ${s.state}` : s.city, s.serviceRegion].filter(Boolean).join(" · ")}</li>}
              {s.businessHours && <li className="flex items-center gap-3"><Clock size={18} aria-hidden className="text-slate-500" />{s.businessHours}</li>}
            </ul>
          ) : (
            <p className="mt-4 text-slate-600">Informações de contato em breve.</p>
          )}
        </section>
      </main>

      <footer className="border-t bg-white py-8 text-center text-sm text-slate-500">
        <p>© {new Date().getFullYear()} {s.name}. Todos os direitos reservados.</p>
        {s.ga4Id && <p className="mt-2"><CookiePreferences id={s.ga4Id} /></p>}
      </footer>
      {s.ga4Id && <GoogleAnalytics id={s.ga4Id} />}
    </div>
  );
}
