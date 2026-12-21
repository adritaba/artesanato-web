import { SeasonalEffects } from "@/components/seasonal-effects";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SEASONAL_THEME_IDS, SEASONAL_THEMES, type SeasonalTheme } from "@/lib/seasonal-themes";
import { chooseSeasonalTheme } from "./actions";

/** Um cartão por época, com prévia animada e o botão de ativar ou desativar. */
export function SeasonCards({ active }: { active: SeasonalTheme | null }) {
  return (
    <ul className="grid gap-6 md:grid-cols-2">
      {SEASONAL_THEME_IDS.map((id) => {
        const { label, description } = SEASONAL_THEMES[id];
        const isActive = id === active;
        return (
          <li key={id}>
            <Card className="h-full gap-0 py-0">
              <div className="relative h-52 overflow-hidden border-b bg-background">
                <SeasonalEffects theme={id} preview />
              </div>
              <CardContent className="flex flex-1 items-center justify-between gap-4 py-4">
                <div className="space-y-1">
                  <h2 className="flex items-center gap-2 font-serif text-xl">
                    {label}
                    {isActive && (
                      <Badge variant="secondary" className="bg-green-100 text-green-900">
                        Ativa
                      </Badge>
                    )}
                  </h2>
                  <p className="text-sm text-muted-foreground">{description}</p>
                </div>
                <form action={chooseSeasonalTheme}>
                  <input type="hidden" name="theme" value={isActive ? "" : id} />
                  <Button
                    type="submit"
                    variant={isActive ? "outline" : "default"}
                    aria-label={`${isActive ? "Desativar" : "Ativar"} ${label}`}
                  >
                    {isActive ? "Desativar" : "Ativar"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
