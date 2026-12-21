import { eq } from "drizzle-orm";
import { db } from "@/db";
import { storeSettings } from "@/db/schema";
import { reportError } from "@/lib/monitoring";
import { isSeasonalTheme, type SeasonalTheme } from "@/lib/seasonal-themes";

const SETTINGS_ID = 1;

/** Época do ano ativa, ou null se nenhuma (ou se o valor gravado não existe mais no código). */
export async function getSeasonalTheme(): Promise<SeasonalTheme | null> {
  const [row] = await db
    .select({ theme: storeSettings.seasonalTheme })
    .from(storeSettings)
    .where(eq(storeSettings.id, SETTINGS_ID));
  return isSeasonalTheme(row?.theme) ? row.theme : null;
}

/** Para o layout da loja: o efeito é só enfeite, então uma falha aqui nunca derruba as páginas. */
export async function getSeasonalThemeOrNone(): Promise<SeasonalTheme | null> {
  try {
    return await getSeasonalTheme();
  } catch (err) {
    await reportError(err, { area: "store.seasonal-theme", severity: "warning" });
    return null;
  }
}

/** Ativa uma época (substitui a anterior) ou, com null, desliga o efeito. */
export async function setSeasonalTheme(theme: SeasonalTheme | null): Promise<void> {
  await db
    .insert(storeSettings)
    .values({ id: SETTINGS_ID, seasonalTheme: theme })
    .onConflictDoUpdate({ target: storeSettings.id, set: { seasonalTheme: theme, updatedAt: new Date() } });
}
