// Servidor: usa o endereco interno (container -> Supabase). Navegador nunca fala direto com o Supabase.
export function supabaseServerUrl(): string {
  const url = process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("SUPABASE_INTERNAL_URL nao configurada");
  return url;
}
export function supabaseAnonKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY nao configurada");
  return key;
}
