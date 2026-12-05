import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAnonKey, supabaseServerUrl } from "@/lib/supabase/config";

const PUBLIC_ADMIN = ["/admin/login", "/admin/recuperar-senha", "/admin/redefinir-senha", "/admin/auth/callback"];

// Renova a sessao e faz o redirecionamento otimista. A autorizacao REAL ocorre no servidor (requireAdmin).
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseServerUrl(), supabaseAnonKey(), {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();

  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/admin") && pathname !== "/admin" && !PUBLIC_ADMIN.includes(pathname) && !data?.claims) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  return response;
}

export const config = { matcher: ["/admin/:path*", "/api/:path*"] };
