import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { storeSettings } from "@/db/schema";
import { isSeasonalTheme, SEASONAL_THEME_IDS } from "@/lib/seasonal-themes";
import { getSeasonalTheme, getSeasonalThemeOrNone, setSeasonalTheme } from "@/lib/store-settings";
import { monitorLines } from "./helpers";

beforeEach(async () => {
  await db.delete(storeSettings);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("épocas do ano", () => {
  it("começa sem nenhuma ativa", async () => {
    expect(await getSeasonalTheme()).toBeNull();
  });

  it("ativa uma por vez e desativa", async () => {
    for (const theme of SEASONAL_THEME_IDS) {
      await setSeasonalTheme(theme);
      expect(await getSeasonalTheme()).toBe(theme);
    }
    expect(await db.select().from(storeSettings)).toHaveLength(1);
    await setSeasonalTheme(null);
    expect(await getSeasonalTheme()).toBeNull();
  });

  it("ignora valores desconhecidos", async () => {
    expect(isSeasonalTheme("carnaval")).toBe(false);
    expect(isSeasonalTheme("toString")).toBe(false);
    expect(isSeasonalTheme(null)).toBe(false);
    await db.insert(storeSettings).values({ seasonalTheme: "carnaval" });
    expect(await getSeasonalTheme()).toBeNull();
  });

  it("uma falha no banco não derruba a loja: fica sem efeito e registra", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(db, "select").mockImplementation(() => {
      throw new Error("tabela não existe");
    });
    expect(await getSeasonalThemeOrNone()).toBeNull();
    expect(monitorLines(spy)[0]).toMatchObject({ area: "store.seasonal-theme", severity: "warning" });
  });
});
