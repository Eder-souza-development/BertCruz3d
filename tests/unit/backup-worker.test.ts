// Testes unitários do worker: configuração, agendamento por fuso, nomes e caminhos seguros.
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, NAME_RE, SAFE_OBJECT_PATH, lastSlot, nextSlot, stamp, validateConfig } from "../../backup-worker/lib.mjs";
import { backupConfigSchema, BACKUP_NAME_RE, DEFAULT_BACKUP_CONFIG } from "@/modules/backup/schemas";

const cfg = (over: Record<string, unknown> = {}) => ({ ...DEFAULT_CONFIG, ...over });
const BS = String.fromCharCode(92);
const iso = (ms: number | null) => new Date(ms as number).toISOString();

describe("configuracao de backup (worker e aplicacao concordam)", () => {
  it("padroes aprovados", () => {
    expect(DEFAULT_CONFIG).toEqual({ enabled: true, frequency: "daily", time: "03:00", weekday: 0, timezone: "America/Sao_Paulo", retention: { daily: 7, weekly: 4, monthly: 3 } });
    expect(DEFAULT_BACKUP_CONFIG).toEqual(DEFAULT_CONFIG);
    expect(validateConfig(DEFAULT_CONFIG).ok).toBe(true);
    expect(backupConfigSchema.safeParse(DEFAULT_CONFIG).success).toBe(true);
  });
  const bad: [string, Record<string, unknown>][] = [
    ["frequencia", { frequency: "hourly" }], ["horario 24:00", { time: "24:00" }], ["horario 3:00", { time: "3:00" }], ["dia da semana 7", { weekday: 7 }],
    ["fuso invalido", { timezone: "Marte/Olimpo" }], ["retencao zero", { retention: { daily: 0, weekly: 4, monthly: 3 } }], ["retencao enorme", { retention: { daily: 7, weekly: 4, monthly: 999 } }],
    ["retencao decimal", { retention: { daily: 1.5, weekly: 4, monthly: 3 } }], ["campo extra", { comando: "rm -rf /" }], ["enabled texto", { enabled: "sim" }],
  ];
  it.each(bad)("rejeita %s nos dois lados", (_n, over) => {
    expect(validateConfig(cfg(over)).ok).toBe(false);
    expect(backupConfigSchema.safeParse(cfg(over)).success).toBe(false);
  });
});

describe("agendamento no fuso America/Sao_Paulo", () => {
  const now = Date.parse("2026-12-05T12:00:00Z"); // 09:00 em Sao Paulo (sabado)
  it("diario 03:00: ultimo e proximo horario", () => {
    expect(iso(lastSlot(cfg(), now))).toBe("2026-12-05T06:00:00.000Z");
    expect(iso(nextSlot(cfg(), now))).toBe("2026-12-06T06:00:00.000Z");
  });
  it("antes do horario do dia, o ultimo e o de ontem (horario perdido)", () => {
    const early = Date.parse("2026-12-05T05:00:00Z"); // 02:00 SP
    expect(iso(lastSlot(cfg(), early))).toBe("2026-12-04T06:00:00.000Z");
    expect(iso(nextSlot(cfg(), early))).toBe("2026-12-05T06:00:00.000Z");
  });
  it("duas vezes ao dia: 03:00 e 15:00", () => {
    const c = cfg({ frequency: "twice_daily" });
    expect(iso(lastSlot(c, now)!)).toBe("2026-12-05T06:00:00.000Z");
    expect(iso(nextSlot(c, now))!).toBe("2026-12-05T18:00:00.000Z");
  });
  it("semanal: domingo 03:00", () => {
    const c = cfg({ frequency: "weekly", weekday: 0 });
    expect(iso(lastSlot(c, now)!)).toBe("2026-11-29T06:00:00.000Z");
    expect(iso(nextSlot(c, now))!).toBe("2026-12-06T06:00:00.000Z");
  });
  it("horario de verao (fuso com mudanca de offset) continua coerente", () => {
    const c = cfg({ timezone: "America/New_York" });
    expect(iso(nextSlot(c, Date.parse("2026-03-07T12:00:00Z")))!).toBe("2026-03-08T07:00:00.000Z"); // 03:00 EST... em 08/03 ja e EDT? (02:00 -> 03:00): valida estabilidade
  });
  it("nome carimbado usa o fuso configurado", () => {
    expect(stamp(Date.parse("2026-12-05T06:00:00Z"), "America/Sao_Paulo")).toBe("2026-12-05_03-00-00");
  });
});

describe("seguranca de nomes e caminhos", () => {
  it("nome de backup valido e sem dados pessoais", () => {
    const ok = "bertcruz3d_backup_2026-12-05_03-00-00_daily_ab12cd34.tar.gz";
    expect(NAME_RE.test(ok)).toBe(true);
    expect(BACKUP_NAME_RE.test(ok)).toBe(true);
    for (const bad of ["../bertcruz3d_backup_2026-12-05_03-00-00_daily_ab12cd34.tar.gz", "bertcruz3d_backup_2026-12-05_03-00-00_daily_ab12cd34.tar.gz.partial", "backup.tar.gz", "bertcruz3d_backup_2026-12-05_03-00-00_daily_ab12cd34.tar.gz/../x", "bertcruz3d_backup_2026-12-05_03-00-00_other_ab12cd34.tar.gz", `C:${BS}x.tar.gz`]) {
      expect(NAME_RE.test(bad), bad).toBe(false);
      expect(BACKUP_NAME_RE.test(bad), bad).toBe(false);
    }
  });
  it("caminhos de objetos do Storage", () => {
    expect(SAFE_OBJECT_PATH.test("orders/83ec8f9b-00db-4f7c-b744-a3157cddd91d/d4d0b5fd-e1a3-441e-ab65-338c6ffafbc0.png")).toBe(true);
    for (const bad of ["../x", "orders/../../etc/passwd", "/abs/path", "orders//x", "orders/a b", `orders/x${BS}y`, ""]) expect(SAFE_OBJECT_PATH.test(bad), bad).toBe(false);
  });
});
