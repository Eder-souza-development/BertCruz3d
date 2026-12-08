// Google Analytics 4 com consentimento (LGPD). Só é renderizado quando há um ID configurado no painel.
// Nada é carregado nem enviado ao Google enquanto o visitante não clicar em "Aceitar". A escolha fica salva neste navegador.
// Não enviamos dados pessoais, financeiros nem das vendas: apenas visitas e cliques em contato (eventos sem identificação).
"use client";
import Script from "next/script";
import { useEffect, useSyncExternalStore } from "react";

const KEY = "bc3d-consent-analytics";
const ID_RE = /^G-[A-Z0-9]{6,14}$/;

// Pequeno "armazenamento" observável: o banner e o botão de preferências reagem à mesma escolha.
const listeners = new Set<() => void>();
const read = () => { try { return localStorage.getItem(KEY) ?? "pending"; } catch { return "pending"; } };
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
function write(v: "granted" | "denied" | "pending") {
  try { if (v === "pending") localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch { /* navegador sem armazenamento */ }
  listeners.forEach((l) => l());
}
const useConsent = () => useSyncExternalStore(subscribe, read, () => "ssr");

type Gtag = (...args: unknown[]) => void;

export function GoogleAnalytics({ id }: { id: string }) {
  const consent = useConsent();
  const valid = ID_RE.test(id);

  // Eventos de clique: qualquer elemento com data-track="nome" (WhatsApp, e-mail, Instagram, botão de contato).
  useEffect(() => {
    if (!valid || consent !== "granted") return;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("[data-track]");
      const name = el?.getAttribute("data-track");
      const gtag = (window as unknown as { gtag?: Gtag }).gtag;
      if (name && gtag) gtag("event", name);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [valid, consent]);

  if (!valid) return null;
  return (
    <>
      {consent === "granted" && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
          <Script id="ga4-init" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${id}',{allow_google_signals:false,allow_ad_personalization_signals:false});`}</Script>
        </>
      )}
      {consent === "pending" && (
        <div role="dialog" aria-label="Aviso de cookies" data-testid="cookie-banner"
          className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-xl border bg-white p-4 text-sm text-slate-700 shadow-lg">
          <p>Usamos cookies de análise (Google Analytics) apenas para entender quantas pessoas visitam o site e quais contatos são mais usados. Nenhum dado pessoal é coletado por nós. Você pode recusar.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => write("granted")} data-testid="cookie-accept" className="rounded-lg bg-[var(--brand-navy)] px-4 py-2 font-semibold text-white hover:opacity-90">Aceitar</button>
            <button type="button" onClick={() => write("denied")} data-testid="cookie-deny" className="rounded-lg border px-4 py-2 font-semibold hover:bg-slate-50">Recusar</button>
          </div>
        </div>
      )}
    </>
  );
}

/** Botão do rodapé para o visitante rever a escolha (mostra o aviso de novo). */
export function CookiePreferences({ id }: { id: string }) {
  if (!ID_RE.test(id)) return null;
  return <button type="button" onClick={() => write("pending")} className="underline underline-offset-2 hover:text-slate-700">Preferências de cookies</button>;
}
