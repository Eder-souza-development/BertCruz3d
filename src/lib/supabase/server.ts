// Cria o cliente Supabase do lado do servidor, lendo/gravando os cookies de sessão do Next.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseAnonKey, supabaseServerUrl } from "./config";

export async function createSupabaseServerClient() {
  const store = await cookies();
  return createServerClient(supabaseServerUrl(), supabaseAnonKey(), {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Chamado de Server Component (somente leitura): o proxy renova a sessao.
        }
      },
    },
  });
}
