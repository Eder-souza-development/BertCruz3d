// Utilitarios dos scripts de administrador: leitura de senha sem eco e gravacao do hash do Better Auth.
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "node:crypto";

export { hashPassword, randomUUID };

/** Pergunta a senha no terminal sem eco. Para automacao use ADMIN_PASSWORD (nao grave em arquivos). */
export async function askPassword(label = "Senha (minimo 8 caracteres): ") {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  process.stdout.write(label);
  return new Promise((resolve) => {
    let s = "";
    process.stdin.setRawMode?.(true); process.stdin.resume(); process.stdin.setEncoding("utf8");
    process.stdin.on("data", function onData(ch) {
      for (const c of ch) {
        if (c === "\r" || c === "\n") { process.stdin.setRawMode?.(false); process.stdin.pause(); process.stdin.off("data", onData); process.stdout.write("\n"); return resolve(s); }
        if (c === "\u0003") process.exit(130);
        if (c === "\u007f" || c === "\b") s = s.slice(0, -1); else s += c;
      }
    });
  });
}
