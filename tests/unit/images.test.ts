// Testes unitários da validação de imagens: assinatura, extensão, corrompidas, EXIF removido, dimensões.
import sharp, { type Sharp } from "sharp";
import { describe, expect, it } from "vitest";
import { detectMime, processImage, sanitizeFilename } from "@/modules/orders/images/process";
import { validateImageMeta } from "@/modules/orders/images/rules";

const mk = (w: number, h: number, fmt: "jpeg" | "png" | "webp", extra?: Sharp) =>
  (extra ?? sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 80, b: 20 } } })).toFormat(fmt).toBuffer();

describe("deteccao de tipo por assinatura", () => {
  it("reconhece JPEG, PNG e WEBP e rejeita o resto", async () => {
    expect(detectMime(await mk(8, 8, "jpeg"))).toBe("image/jpeg");
    expect(detectMime(await mk(8, 8, "png"))).toBe("image/png");
    expect(detectMime(await mk(8, 8, "webp"))).toBe("image/webp");
    expect(detectMime(await sharp({ create: { width: 4, height: 4, channels: 3, background: "red" } }).gif().toBuffer())).toBeNull();
    expect(detectMime(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(detectMime(Buffer.from("MZ\x90\x00 executavel"))).toBeNull();
    expect(detectMime(Buffer.alloc(0))).toBeNull();
  });
});

describe("processamento e validacao", () => {
  it.each([["jpeg", "image/jpeg", "jpg"], ["png", "image/png", "png"], ["webp", "image/webp", "webp"]] as const)("aceita %s valido", async (fmt, mime, ext) => {
    const r = await processImage(await mk(120, 80, fmt), mime, `foto.${ext}`);
    expect(r).toMatchObject({ mimeType: mime, extension: ext === "jpg" ? "jpg" : ext, width: 120, height: 80 });
    expect(r.sizeBytes).toBe(r.buffer.length);
  });
  it("aceita extensao .jpeg", async () => { expect((await processImage(await mk(10, 10, "jpeg"), "image/jpeg", "a.JPEG")).extension).toBe("jpg"); });

  it("rejeita arquivo vazio, extensao fora da lista e MIME fora da lista", async () => {
    await expect(processImage(Buffer.alloc(0), "image/png", "a.png")).rejects.toThrow(/vazio/);
    const png = await mk(10, 10, "png");
    await expect(processImage(png, "image/png", "a.gif")).rejects.toThrow(/Formato/);
    await expect(processImage(png, "image/gif", "a.png")).rejects.toThrow(/Tipo/);
    await expect(processImage(png, "image/png", "a.svg")).rejects.toThrow(/Formato/);
  });
  it("rejeita extensao/MIME falsificados (conteudo real diferente)", async () => {
    const png = await mk(10, 10, "png"), jpg = await mk(10, 10, "jpeg");
    await expect(processImage(png, "image/jpeg", "a.jpg")).rejects.toThrow(/não correspondem/);
    await expect(processImage(jpg, "image/png", "a.png")).rejects.toThrow(/não correspondem/);
    await expect(processImage(jpg, "image/jpeg", "a.png")).rejects.toThrow(/não correspondem/);
  });
  it("rejeita texto/executavel/SVG renomeados como imagem", async () => {
    await expect(processImage(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"), "image/png", "a.png")).rejects.toThrow(/não é uma imagem/);
    await expect(processImage(Buffer.from("MZ\x90\x00".repeat(50)), "image/jpeg", "a.jpg")).rejects.toThrow(/não é uma imagem/);
  });
  it("rejeita imagens corrompidas ou truncadas (assinatura valida, dados invalidos)", async () => {
    const png = await mk(300, 300, "png", sharp({ create: { width: 300, height: 300, channels: 3, background: "blue" } }).blur(1));
    await expect(processImage(png.subarray(0, Math.floor(png.length / 2)), "image/png", "a.png")).rejects.toThrow(/corrompido/);
    const jpg = await mk(300, 300, "jpeg", sharp(Buffer.from(Array.from({ length: 300 * 300 * 3 }, (_, i) => (i * 7) % 256)), { raw: { width: 300, height: 300, channels: 3 } }));
    await expect(processImage(jpg.subarray(0, Math.floor(jpg.length / 2)), "image/jpeg", "a.jpg")).rejects.toThrow(/corrompido/);
    const fake = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("isto nao e png de verdade")]);
    await expect(processImage(fake, "image/png", "a.png")).rejects.toThrow(/corrompido/);
  });
  it("rejeita acima de 5.000.000 bytes", async () => {
    const big = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(5_000_001)]);
    await expect(processImage(big, "image/jpeg", "a.jpg")).rejects.toThrow(/5 MB/);
  });
  it("rejeita dimensoes acima do limite", async () => {
    const wide = await sharp({ create: { width: 12_001, height: 1, channels: 3, background: "white" } }).png().toBuffer();
    await expect(processImage(wide, "image/png", "a.png")).rejects.toThrow(/Dimensões/);
  });
  it("remove EXIF e metadados, preservando a imagem", async () => {
    const withExif = await sharp({ create: { width: 64, height: 64, channels: 3, background: "green" } })
      .withExif({ IFD0: { Copyright: "SEGREDO-GPS-123", Artist: "Fulano" } }).jpeg().toBuffer();
    expect(withExif.includes(Buffer.from("SEGREDO-GPS-123"))).toBe(true); // o arquivo de entrada tem metadado
    const r = await processImage(withExif, "image/jpeg", "a.jpg");
    expect(r.buffer.includes(Buffer.from("SEGREDO-GPS-123"))).toBe(false);
    expect((await sharp(r.buffer).metadata()).exif).toBeUndefined();
  });
  it("descarta conteudo anexado ao final do arquivo (polyglot)", async () => {
    const png = await mk(20, 20, "png");
    const r = await processImage(Buffer.concat([png, Buffer.from("<?php system($_GET['x']); ?>")]), "image/png", "a.png");
    expect(r.buffer.includes(Buffer.from("<?php"))).toBe(false);
  });
  it("aplica a orientacao EXIF (dimensoes finais)", async () => {
    const rotated = await sharp({ create: { width: 100, height: 40, channels: 3, background: "red" } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const r = await processImage(rotated, "image/jpeg", "a.jpg");
    expect([r.width, r.height]).toEqual([40, 100]);
  });
});

describe("nomes e validacao rapida do cliente", () => {
  it("sanitiza nomes", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename("C:\\Users\\x\\foto<1>.png")).toBe("foto1.png");
    expect(sanitizeFilename("a\u0000b\nc.png")).toBe("abc.png");
    expect(sanitizeFilename("   ")).toBe("imagem");
    expect(sanitizeFilename("a".repeat(400)).length).toBe(255);
  });
  it("validateImageMeta", () => {
    expect(validateImageMeta({ name: "a.png", size: 10, type: "image/png" })).toBeNull();
    expect(validateImageMeta({ name: "a.png", size: 5_000_001, type: "image/png" })).toMatch(/5 MB/);
    expect(validateImageMeta({ name: "a.gif", size: 10, type: "image/gif" })).toMatch(/Formato/);
    expect(validateImageMeta({ name: "a.png", size: 10, type: "image/gif" })).toMatch(/Tipo/);
    expect(validateImageMeta({ name: "a.png", size: 0, type: "image/png" })).toMatch(/vazio/);
  });
});
