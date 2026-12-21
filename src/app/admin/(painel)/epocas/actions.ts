"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { isSeasonalTheme } from "@/lib/seasonal-themes";
import { setSeasonalTheme } from "@/lib/store-settings";

/** Ativa a época enviada em `theme`; com o campo vazio, desliga o efeito. */
export async function chooseSeasonalTheme(formData: FormData): Promise<void> {
  await requireAdmin();
  const theme = formData.get("theme");
  if (theme !== "" && !isSeasonalTheme(theme)) return;
  await setSeasonalTheme(theme === "" ? null : theme);
  revalidatePath("/", "layout");
}
