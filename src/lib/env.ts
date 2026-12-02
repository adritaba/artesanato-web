import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL é obrigatória"),
  MP_ACCESS_TOKEN: z.string().min(1, "MP_ACCESS_TOKEN é obrigatória"),
  MP_WEBHOOK_SECRET: z.string().optional(),
  // Assina as sessões do painel de administração. Gere com:
  // node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET deve ter ao menos 32 caracteres"),
  // Protege a rota /api/cron/expire-orders. Sem ele, a rota fica desativada.
  CRON_SECRET: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().min(16, "CRON_SECRET deve ter ao menos 16 caracteres").optional(),
  ),
  APP_URL: z.url().default("http://localhost:3000"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/**
 * Lê e valida as variáveis de ambiente na primeira chamada.
 * É preguiçoso de propósito: o `next build` (ex.: no Docker) roda sem segredos.
 */
export function env(): Env {
  if (!cached) {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(`Variáveis de ambiente inválidas:\n${z.prettifyError(parsed.error)}`);
    }
    cached = parsed.data;
  }
  return cached;
}

export function appUrl(path = ""): string {
  return new URL(path, env().APP_URL).toString();
}

/** Mercado Pago só aceita auto_return e notification_url com URLs públicas https. */
export function isPublicHttps(): boolean {
  const url = new URL(env().APP_URL);
  return url.protocol === "https:" && url.hostname !== "localhost";
}
