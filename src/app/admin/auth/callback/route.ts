// Callback do link de recuperação de senha: troca o código PKCE por uma sessão temporária e leva à tela de nova senha.
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Recebe o link de recuperacao (PKCE): troca o codigo por sessao e marca o contexto de recuperacao.
export async function GET(request: NextRequest) {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin;
  const code = request.nextUrl.searchParams.get("code");
  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const res = NextResponse.redirect(`${base}/admin/redefinir-senha`);
      res.cookies.set("bc_recovery", "1", { httpOnly: true, sameSite: "lax", path: "/admin", maxAge: 600, secure: base.startsWith("https") });
      return res;
    }
  }
  return NextResponse.redirect(`${base}/admin/recuperar-senha?erro=link`);
}
