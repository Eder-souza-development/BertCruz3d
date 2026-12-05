// Testes da retenção: mantém N cópias válidas, nunca apaga manuais nem a última válida.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "bc-retention-"));
type Worker = { applyRetention: (cfg: unknown, currentRunId: string) => void };
let w: Worker;

const name = (day: number, cat: string, id: string) => `bertcruz3d_backup_2026-11-${String(day).padStart(2, "0")}_03-00-00_${cat}_${id}.tar.gz`;
function put(cat: string, day: number, id: string, { valid = true, finished }: { valid?: boolean; finished?: string } = {}) {
  const n = name(day, cat, id);
  fs.mkdirSync(path.join(root, cat), { recursive: true });
  fs.writeFileSync(path.join(root, cat, n), "x");
  fs.writeFileSync(path.join(root, cat, `${n}.meta.json`), JSON.stringify({ id: `run-${id}`, name: n, category: cat, type: cat === "manual" ? "manual" : "automatic", finishedAt: finished ?? `2026-11-${String(day).padStart(2, "0")}T06:00:00.000Z`, validation: { result: valid ? "ok" : "failed" } }));
  return n;
}
const files = (cat: string) => fs.readdirSync(path.join(root, cat)).filter((f) => f.endsWith(".tar.gz")).sort();

beforeAll(async () => {
  process.env.BACKUP_DIR = root; process.env.CONTROL_DIR = path.join(root, "_control"); process.env.WORK_DIR = path.join(root, "_work");
  w = (await import("../../backup-worker/backup.mjs")) as Worker;
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe("retencao", () => {
  it("mantem N validos por categoria, nunca toca manuais, invalidos nem arquivos desconhecidos", () => {
    for (let d = 1; d <= 10; d++) put("daily", d, `d${String(d).padStart(7, "0")}`.slice(0, 8).replace(/[^a-f0-9]/g, "a"));
    const bad = put("daily", 11, "bbbbbbbb", { valid: false });
    const manuals = [1, 2, 3].map((d) => put("manual", d, `c${d}cccccc`));
    fs.writeFileSync(path.join(root, "daily", "notas.txt"), "nao apagar");
    fs.writeFileSync(path.join(root, "daily", `${name(12, "daily", "aaaaaaaa")}.partial`), "em andamento");
    w.applyRetention({ retention: { daily: 7, weekly: 4, monthly: 3 } }, "nenhum");
    const left = files("daily");
    expect(left.filter((f) => f !== bad)).toHaveLength(7);
    expect(left).toContain(bad); // nao validado: nao conta e nao e apagado
    expect(files("manual")).toEqual(manuals.sort());
    expect(fs.existsSync(path.join(root, "daily", "notas.txt"))).toBe(true);
    expect(fs.readdirSync(path.join(root, "daily")).some((f) => f.endsWith(".partial"))).toBe(true);
    // os mais recentes foram mantidos
    expect(left.some((f) => f.includes("2026-11-10"))).toBe(true);
    expect(left.some((f) => f.includes("2026-11-01"))).toBe(false);
    // metadados dos removidos tambem saem
    expect(fs.readdirSync(path.join(root, "daily")).filter((f) => f.endsWith(".meta.json"))).toHaveLength(8);
  });

  it("nunca remove a ultima copia valida, mesmo com retencao minima", () => {
    w.applyRetention({ retention: { daily: 1, weekly: 1, monthly: 1 } }, "nenhum");
    const left = files("daily").filter((f) => !f.includes("bbbbbbbb"));
    expect(left).toHaveLength(1);
    expect(left[0]).toContain("2026-11-10");
  });
});
