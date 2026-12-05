// Health check do Docker: o worker está saudável se o arquivo worker.json foi atualizado nos últimos 90 s.
import fs from "node:fs";
try {
  const h = JSON.parse(fs.readFileSync((process.env.CONTROL_DIR || "/control") + "/worker.json", "utf8"));
  process.exit(Date.now() - Date.parse(h.updatedAt) < 90_000 ? 0 : 1);
} catch { process.exit(1); }
