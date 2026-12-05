// Limite simples em memoria (instancia unica local). Janela deslizante por chave.
const hits = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
  return true;
}

/** Apenas consulta (nao registra). Use junto de recordFailure para contar somente falhas. */
export function isRateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  return (hits.get(key) ?? []).filter((t) => now - t < windowMs).length >= max;
}
export function recordFailure(key: string): void {
  const list = hits.get(key) ?? [];
  list.push(Date.now());
  hits.set(key, list);
}
export function clearFailures(key: string): void { hits.delete(key); }
