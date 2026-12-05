// Testes das regras do backup: quando executar (inclui horário perdido), espaço em disco e compatibilidade de restauração.
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, compatibilityError, scheduleDecision, spaceError } from "../../backup-worker/lib.mjs";

const NOW = Date.parse("2026-12-05T12:00:00Z"); // 09:00 em Sao Paulo; ultimo horario programado: 03:00 (06:00Z)
const SLOT = Date.parse("2026-12-05T06:00:00Z");
const base = { cfg: { ...DEFAULT_CONFIG }, now: NOW, lastSuccessMs: 0, lastAttemptMs: 0, servicesOk: true };

describe("decisao de backup programado", () => {
  it("horario perdido (nunca houve backup): executa UMA copia de recuperacao", () => {
    expect(scheduleDecision(base)).toMatchObject({ run: true, trigger: "recovered" });
  });
  it("logo apos o horario: execucao normal, nao recuperacao", () => {
    expect(scheduleDecision({ ...base, now: SLOT + 60_000 })).toMatchObject({ run: true, trigger: "scheduled" });
  });
  it("ja existe copia posterior ao ultimo horario: nao repete (sem dezenas de retroativos)", () => {
    expect(scheduleDecision({ ...base, lastSuccessMs: SLOT + 1000 })).toEqual({ run: false, reason: "up-to-date" });
    // varios dias desligado: ainda e uma unica decisao verdadeira, que passa a falsa apos o sucesso
    const d = scheduleDecision({ ...base, now: Date.parse("2026-12-20T12:00:00Z"), lastSuccessMs: Date.parse("2026-12-05T06:00:00Z") });
    expect(d.run).toBe(true);
    expect(scheduleDecision({ ...base, now: Date.parse("2026-12-20T12:00:00Z"), lastSuccessMs: Date.parse("2026-12-20T12:01:00Z") }).run).toBe(false);
  });
  it("automatico desativado: nunca executa, nem recuperacao", () => {
    expect(scheduleDecision({ ...base, cfg: { ...DEFAULT_CONFIG, enabled: false } })).toEqual({ run: false, reason: "disabled" });
  });
  it("servicos indisponiveis: adia", () => {
    expect(scheduleDecision({ ...base, servicesOk: false })).toEqual({ run: false, reason: "services-unavailable" });
  });
  it("tentativa recente que falhou: aguarda 30 min antes de insistir", () => {
    expect(scheduleDecision({ ...base, lastAttemptMs: NOW - 10 * 60_000 })).toEqual({ run: false, reason: "cooldown" });
    expect(scheduleDecision({ ...base, lastAttemptMs: NOW - 31 * 60_000 }).run).toBe(true);
  });
  it("respeita frequencia e horario alterados", () => {
    const later = { ...DEFAULT_CONFIG, time: "10:00" }; // 09:00 SP: o horario de hoje ainda nao chegou
    expect(scheduleDecision({ ...base, cfg: later, lastSuccessMs: Date.parse("2026-12-04T13:00:30Z") }).run).toBe(false);
    const twice = { ...DEFAULT_CONFIG, frequency: "twice_daily" }; // 03:00 e 15:00
    expect(scheduleDecision({ ...base, cfg: twice, now: Date.parse("2026-12-05T18:30:00Z"), lastSuccessMs: SLOT + 1000 })).toMatchObject({ run: true });
  });
});

describe("espaco em disco", () => {
  it("falha de forma compreensivel quando insuficiente", () => {
    expect(spaceError(100e6, 500e6)).toContain("Espaço em disco insuficiente");
    expect(spaceError(900e6, 500e6)).toBeNull();
    expect(spaceError(null, 500e6)).toBeNull(); // nao mensuravel: nao bloqueia
  });
});

describe("compatibilidade de restauracao", () => {
  const m = { formatVersion: 1, postgresVersion: "17.12", migrations: ["a", "b"] };
  it("aceita ambiente identico", () => expect(compatibilityError(m, "17.9", ["a", "b"])).toBeNull());
  it("recusa formato, versao major e migrations diferentes", () => {
    expect(compatibilityError({ ...m, formatVersion: 2 }, "17.9", ["a", "b"])).toContain("formato");
    expect(compatibilityError(m, "16.4", ["a", "b"])).toContain("PostgreSQL incompatível");
    expect(compatibilityError(m, "17.9", ["a"])).toContain("migrations");
    expect(compatibilityError(m, "17.9", ["a", "b", "c"])).toContain("migrations");
  });
});
