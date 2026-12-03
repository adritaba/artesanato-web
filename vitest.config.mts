import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // Cada arquivo de teste roda isolado, com o próprio Postgres em memória (PGlite).
    isolate: true,
    // Aplicar as migrações no PGlite leva alguns segundos na primeira vez.
    testTimeout: 20_000,
    hookTimeout: 60_000,
    // Valores fictícios: env() exige estas variáveis, mas nenhum teste fala com serviços reais.
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgres://pglite-em-memoria",
      MP_ACCESS_TOKEN: "TEST-token-ficticio",
      BETTER_AUTH_SECRET: "segredo-de-teste-com-mais-de-32-caracteres",
      APP_URL: "http://localhost:3000",
      RESEND_API_KEY: "",
      MELHOR_ENVIO_TOKEN: "",
      ALERT_EMAIL: "",
    },
  },
});
