/** Épocas do ano que dão um efeito visual à loja. Sem acesso ao banco: pode ser usado em qualquer componente. */
export const SEASONAL_THEMES = {
  natal: { label: "Natal", description: "Neve caindo devagar no fundo da loja." },
  pascoa: { label: "Páscoa", description: "Coelhinhos e cenouras descendo com um leve balanço." },
  criancas: { label: "Dia das Crianças", description: "Bonequinhos de menino e menina flutuando com balões de festa." },
  junina: { label: "Festa Junina", description: "Balõezinhos subindo e fogueiras acesas no pé da tela." },
} as const;

export type SeasonalTheme = keyof typeof SEASONAL_THEMES;

export const SEASONAL_THEME_IDS = Object.keys(SEASONAL_THEMES) as SeasonalTheme[];

export function isSeasonalTheme(value: unknown): value is SeasonalTheme {
  return typeof value === "string" && Object.hasOwn(SEASONAL_THEMES, value);
}
