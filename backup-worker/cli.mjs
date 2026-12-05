// Utilitario local: solicita um backup manual ao worker (mesmo mecanismo da interface) e acompanha o resultado.
import crypto from "node:crypto";
import path from "node:path";
import { CONTROL, readJson, writeJsonAtomic } from "./lib.mjs";

if (process.argv[2] !== "backup") { console.log("Uso: cli.mjs backup"); process.exit(2); }
const id = crypto.randomUUID();
writeJsonAtomic(path.join(CONTROL, "requests", `${id}.json`), { id, type: "manual", requestedAt: new Date().toISOString() });
console.log(`Backup solicitado (${id}). Acompanhando...`);
let last = "";
for (let i = 0; i < 1200; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  const r = readJson(path.join(CONTROL, "runs", `${id}.json`));
  if (!r) { if (i > 15) { console.error("O backup-worker não respondeu. Verifique: docker compose logs backup-worker"); process.exit(1); } continue; }
  const cur = r.steps.find((s) => s.state === "running");
  const line = `${r.state}${cur ? ` - ${cur.label}` : ""}`;
  if (line !== last) { console.log(line); last = line; }
  if (r.state === "completed") { console.log(`OK: ${r.file}`); process.exit(0); }
  if (r.state === "failed") { console.error(`FALHOU: ${r.error}`); process.exit(1); }
}
process.exit(1);
