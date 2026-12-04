import { z } from "zod";

/** Trata "" (comum no .env) como "não definido". */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === "" ? undefined : v), schema.optional());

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
  // E-mails aos clientes (Resend). Sem a chave, os e-mails só aparecem no log do servidor.
  RESEND_API_KEY: optional(z.string().startsWith("re_", "RESEND_API_KEY deve começar com re_")),
  // Remetente. O de teste do Resend só entrega para o e-mail da própria conta Resend;
  // em produção, use um endereço do domínio verificado (ex.: Ateliê <pedidos@sualoja.com.br>).
  EMAIL_FROM: z.string().default("Ateliê <onboarding@resend.dev>"),
  // Só para dev: manda TODOS os e-mails para este endereço (o destinatário original vai no assunto).
  EMAIL_OVERRIDE_TO: optional(z.email("EMAIL_OVERRIDE_TO deve ser um e-mail")),
  // Onde ficam as fotos dos produtos (src/lib/storage.ts). "local" grava em disco (UPLOADS_DIR);
  // "s3" grava num bucket compatível com S3 (ex.: Cloudflare R2), configurado pelas S3_*.
  // Em dev o padrão é "local"; em produção, sem valor, o upload fica desligado.
  STORAGE_DRIVER: optional(z.enum(["local", "s3"])),
  UPLOADS_DIR: z.string().default("uploads"),
  // Bucket S3 (STORAGE_DRIVER=s3). No R2: https://<account-id>.r2.cloudflarestorage.com
  S3_ENDPOINT: optional(z.url("S3_ENDPOINT deve ser uma URL")),
  S3_BUCKET: optional(z.string()),
  S3_ACCESS_KEY_ID: optional(z.string()),
  S3_SECRET_ACCESS_KEY: optional(z.string()),
  // O R2 aceita "auto".
  S3_REGION: z.string().default("auto"),
  // Monitoramento (src/lib/monitoring.ts): recebe e-mail nos erros críticos. Sem ele, só log.
  ALERT_EMAIL: optional(z.email("ALERT_EMAIL deve ser um e-mail")),
  // Frete pelo Melhor Envio (src/lib/melhor-envio.ts). Sem token, usa a tabela fixa por UF.
  MELHOR_ENVIO_TOKEN: optional(z.string()),
  MELHOR_ENVIO_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
  // CEP de onde as peças saem (8 dígitos). Obrigatório junto com o token.
  MELHOR_ENVIO_FROM_ZIP: optional(z.string().regex(/^\d{5}-?\d{3}$/, "MELHOR_ENVIO_FROM_ZIP deve ser um CEP")),
  // A API exige "NomeDaAplicação (e-mail de contato técnico)". Ex.: "Atelie (dev@sualoja.com.br)".
  MELHOR_ENVIO_USER_AGENT: optional(z.string()),
  // Serviços oferecidos (ids separados por vírgula, ex.: "1,2,3,4,17"). Vazio = todos os da conta.
  MELHOR_ENVIO_SERVICES: optional(z.string().regex(/^\d+(,\d+)*$/, "MELHOR_ENVIO_SERVICES: ids separados por vírgula")),
}).superRefine((e, ctx) => {
  if (e.STORAGE_DRIVER !== "s3") return;
  for (const name of ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const) {
    if (!e[name]) ctx.addIssue({ code: "custom", path: [name], message: `${name} é obrigatória com STORAGE_DRIVER=s3` });
  }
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

/** Só para testes: faz a próxima chamada de env() ler process.env de novo. */
export function resetEnvCache(): void {
  cached = undefined;
}

export function appUrl(path = ""): string {
  return new URL(path, env().APP_URL).toString();
}

/** Mercado Pago só aceita auto_return e notification_url com URLs públicas https. */
export function isPublicHttps(): boolean {
  const url = new URL(env().APP_URL);
  return url.protocol === "https:" && url.hostname !== "localhost";
}
