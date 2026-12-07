// Endereço do modelo no MakerWorld (makerworld.com): validação, normalização e rótulo curto para exibir.
// Só aceita os domínios do MakerWorld, para que o link guardado nunca leve a outro site nem use esquemas perigosos (javascript:, data:...).
// Sem "server-only": o mesmo código roda no formulário (cliente) e no servidor.

/** makerworld.com e makerworld.com.cn, com ou sem subdomínio (www, etc.). "evilmakerworld.com" e "makerworld.com.evil.com" NÃO passam. */
const HOST = /^(?:[a-z0-9-]+\.)*makerworld\.com(?:\.cn)?$/;

export const MAKERWORLD_URL_MAX = 500;

/**
 * Devolve o endereço normalizado (sempre https, sem espaços) ou null se não for um link válido do MakerWorld.
 * Aceita colar sem o "https://" (ex.: "makerworld.com/pt/models/123").
 */
export function normalizeMakerworldUrl(raw: string): string | null {
  let s = raw.trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`;
  let u: URL;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password || u.port) return null; // nada de usuario:senha@ ou portas estranhas
  if (!HOST.test(u.hostname.toLowerCase())) return null;
  u.protocol = "https:";
  const out = u.toString();
  return out.length <= MAKERWORLD_URL_MAX ? out : null;
}

/** Texto curto do link (ex.: "makerworld.com/pt/models/123-vaso"), para não estourar o layout com endereços longos. */
export function makerworldLabel(url: string): string {
  try {
    const u = new URL(url);
    const text = `${u.hostname.replace(/^www\./, "")}${u.pathname === "/" ? "" : u.pathname}`;
    return text.length > 48 ? `${text.slice(0, 47)}…` : text;
  } catch { return url; }
}
