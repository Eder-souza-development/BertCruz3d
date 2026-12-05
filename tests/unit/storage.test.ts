// Testes do armazenamento em disco: gravação atômica, remoção, caminhos seguros e URLs assinadas (assinatura, validade, adulteração).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let dir: string;
let storage: typeof import("@/lib/storage");

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "bc-storage-"));
  process.env.STORAGE_DIR = dir;
  process.env.STORAGE_SIGNING_SECRET = "s".repeat(40);
  storage = await import("@/lib/storage");
});
afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); vi.useRealTimers(); });

const BS = String.fromCharCode(92); // barra invertida

describe("caminhos", () => {
  it("aceita caminhos simples e recusa traversal, absolutos e vazios", () => {
    expect(storage.resolveObject("orders/abc/def.png")).toBe(path.join(dir, "orders", "abc", "def.png"));
    for (const bad of ["../x.png", "orders/../../x.png", "/etc/passwd", "orders//x.png", "", "a b.png", `orders${BS}x.png`, "C:/x.png"]) expect(() => storage.resolveObject(bad), bad).toThrow();
  });
});

describe("gravar, ler e remover", () => {
  it("grava atomicamente, recusa sobrescrever sem upsert e permite com upsert", async () => {
    await storage.putObject("orders/o1/i1.png", Buffer.from("um"), "image/png");
    expect((await storage.getObject("orders/o1/i1.png"))?.toString()).toBe("um");
    await expect(storage.putObject("orders/o1/i1.png", Buffer.from("dois"), "image/png")).rejects.toThrow(/já existe/);
    await storage.putObject("orders/o1/i1.png", Buffer.from("dois"), "image/png", true);
    expect((await storage.getObject("orders/o1/i1.png"))?.toString()).toBe("dois");
    expect(fs.readdirSync(path.join(dir, "orders", "o1")).filter((n) => n.endsWith(".tmp"))).toEqual([]);
  });
  it("remove e devolve vazio; arquivo inexistente nao e erro; caminho invalido e reportado", async () => {
    expect(await storage.removeObjects(["orders/o1/i1.png", "orders/o1/nao-existe.png"])).toEqual([]);
    expect(await storage.getObject("orders/o1/i1.png")).toBeNull();
    expect(await storage.removeObjects(["../fora.png"])).toEqual(["../fora.png"]);
  });
});

describe("URLs assinadas", () => {
  const parse = (u: string) => { const x = new URL(u, "http://x"); return { path: decodeURIComponent(x.pathname.replace("/api/files/", "")), exp: Number(x.searchParams.get("exp")), sig: x.searchParams.get("sig")! }; };
  it("valida a propria assinatura; recusa outro caminho, assinatura alterada e URL expirada", async () => {
    const url = (await storage.signPaths(["orders/o1/i1.png"])).get("orders/o1/i1.png")!;
    expect(url).toMatch(/^\/api\/files\/orders\/o1\/i1\.png\?exp=\d+&sig=[a-f0-9]{64}$/);
    const { path: p, exp, sig } = parse(url);
    expect(storage.verifySignature(p, exp, sig)).toBe(true);
    expect(storage.verifySignature("orders/o1/outra.png", exp, sig)).toBe(false);
    expect(storage.verifySignature(p, exp + 1, sig)).toBe(false);
    expect(storage.verifySignature(p, exp, sig.replace(/^./, sig[0] === "a" ? "b" : "a"))).toBe(false);
    expect(storage.verifySignature(p, exp, "curta")).toBe(false);
    vi.useFakeTimers(); vi.setSystemTime(Date.now() + (storage.SIGNED_URL_TTL_SECONDS + 5) * 1000);
    expect(storage.verifySignature(p, exp, sig)).toBe(false); // expirou
    vi.useRealTimers();
  });
  it("ignora caminhos inseguros ao assinar", async () => {
    expect((await storage.signPaths(["../x.png"])).size).toBe(0);
  });
});
