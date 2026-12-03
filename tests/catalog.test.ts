import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { banners } from "@/db/schema";
import { bannerFormSchema, bannerStatus, listLiveBanners, parseBrasiliaDateTime, toBrasiliaInput } from "@/lib/banners";
import { DEFAULT_PACKAGE, parsePriceToCents, productFormSchema, slugify } from "@/lib/products";

describe("produtos", () => {
  it("lê preços em formato brasileiro", () => {
    expect(parsePriceToCents("189,90")).toBe(18990);
    expect(parsePriceToCents("R$ 1.234,56")).toBe(123456);
    expect(parsePriceToCents("189.90")).toBe(18990);
    expect(parsePriceToCents("189")).toBe(18900);
    expect(parsePriceToCents("1,999")).toBeNull();
    expect(parsePriceToCents("abc")).toBeNull();
  });

  it("gera o endereço a partir do nome", () => {
    expect(slugify("Vaso de Cerâmica Nº 2")).toBe("vaso-de-ceramica-no-2");
    expect(slugify("  Colar — açaí!  ")).toBe("colar-acai");
  });

  it("valida peso e medidas da embalagem", () => {
    const base = { name: "Vaso", price: "100", stock: "1", ...DEFAULT_PACKAGE };
    const ok = productFormSchema.parse(Object.fromEntries(Object.entries(base).map(([k, v]) => [k, String(v)])));
    expect(ok).toMatchObject({ weightGrams: 300, lengthCm: 20, widthCm: 15, heightCm: 10 });
    expect(productFormSchema.safeParse({ ...base, weightGrams: "0" }).success).toBe(false);
    expect(productFormSchema.safeParse({ ...base, heightCm: "2,5" }).success).toBe(false);
    expect(productFormSchema.safeParse({ ...base, lengthCm: "500" }).success).toBe(false);
  });
});

describe("banners", () => {
  it("converte o horário de Brasília nos dois sentidos", () => {
    const d = parseBrasiliaDateTime("2026-11-27T00:00")!;
    expect(d.toISOString()).toBe("2026-11-27T03:00:00.000Z");
    expect(toBrasiliaInput(d)).toBe("2026-11-27T00:00");
    expect(parseBrasiliaDateTime("27/11/2026")).toBeNull();
    expect(toBrasiliaInput(null)).toBe("");
  });

  it("valida link e período", () => {
    const ok = (v: Record<string, string>) => bannerFormSchema.safeParse({ altText: "Black Friday", ...v }).success;
    expect(ok({ linkUrl: "/produtos/vaso" })).toBe(true);
    expect(ok({ linkUrl: "https://example.com/x" })).toBe(true);
    expect(ok({ linkUrl: "//evil.example" })).toBe(false);
    expect(ok({ linkUrl: "javascript:alert(1)" })).toBe(false);
    expect(ok({ startsAt: "2026-12-10T00:00", endsAt: "2026-12-01T00:00" })).toBe(false);
  });

  it("situação e lista da loja respeitam ativo e período", async () => {
    const now = new Date();
    const day = 24 * 60 * 60 * 1000;
    const base = { desktopImageUrl: "/x.webp", altText: "x" };
    const rows = await db
      .insert(banners)
      .values([
        { ...base, altText: "no ar" },
        { ...base, altText: "agendado", startsAt: new Date(now.getTime() + day) },
        { ...base, altText: "encerrado", endsAt: new Date(now.getTime() - day) },
        { ...base, altText: "inativo", active: false },
        { ...base, altText: "no período", startsAt: new Date(now.getTime() - day), endsAt: new Date(now.getTime() + day) },
      ])
      .returning();

    expect(rows.map((b) => bannerStatus(b, now))).toEqual(["live", "scheduled", "ended", "inactive", "live"]);
    expect((await listLiveBanners()).map((b) => b.altText)).toEqual(["no ar", "no período"]);
  });
});
