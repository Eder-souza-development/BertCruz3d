// Cliente fetch para as APIs internas. Nunca envia valores monetarios calculados.
export type ApiResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; error: string; code?: string; fieldErrors?: Record<string, string>; body?: Record<string, unknown> };

export async function apiFetch<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      ...init, credentials: "same-origin",
      headers: { ...(init?.json !== undefined ? { "Content-Type": "application/json" } : {}), ...init?.headers },
      body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    });
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- navegacao completa limpa o estado da sessao
    if (res.status === 401) { window.location.assign("/admin/login"); return { ok: false, status: 401, error: "Sessão expirada." }; }
    if (res.status === 204) return { ok: true, status: 204, data: undefined as T };
    const body = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, status: res.status, data: body as T };
    return { ok: false, status: res.status, error: body.error ?? "Falha na operação.", code: body.code, fieldErrors: body.fieldErrors, body };
  } catch {
    return { ok: false, status: 0, error: "Falha de conexão. Verifique se o sistema está em execução." };
  }
}
