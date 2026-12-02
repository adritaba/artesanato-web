import { defineConfig } from "drizzle-kit";
import { withStrictSsl } from "./src/db/url";

// drizzle-kit não carrega o .env sozinho.
try {
  process.loadEnvFile(".env");
} catch {
  // Sem .env: usa as variáveis já presentes no ambiente (CI, produção).
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // Migrações devem usar a conexão direta do Neon (sem pooler), se houver.
    url: withStrictSsl(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL) ?? "",
  },
});
