// Proxy (middleware do Next 16): redirecionamento OTIMISTA do painel quando não há cookie de sessão.
// A autorização REAL acontece no servidor (requireAdmin / requireAdminApi: sessão válida no banco + perfil ADMIN).
import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/admin") && pathname !== "/admin" && pathname !== "/admin/login" && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/api/:path*"] };
