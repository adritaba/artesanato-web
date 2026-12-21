import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getSeasonalTheme } from "@/lib/store-settings";
import { SeasonCards } from "./season-cards";

export const metadata: Metadata = { title: "Épocas do ano" };

export default async function AdminSeasonsPage() {
  await requireAdmin();
  const active = await getSeasonalTheme();

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Épocas do ano</h1>
      <p className="text-sm text-muted-foreground">
        A época ativa dá à loja um efeito suave no fundo das páginas. Só uma fica ativa por vez, até você desativar ou
        escolher outra. {active === null && "Nenhuma está ativa agora."}
      </p>
      <SeasonCards active={active} />
    </div>
  );
}
