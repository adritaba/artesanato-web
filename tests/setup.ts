import { vi } from "vitest";

/**
 * Troca o banco do app (src/db, que conecta no Neon) por um Postgres em memória (PGlite),
 * com as migrações do Drizzle aplicadas. Cada arquivo de teste recebe um banco novo e vazio.
 */
vi.mock("@/db", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const schema = await import("@/db/schema");

  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return { db, pool: { end: async () => client.close() } };
});

// Testes não mandam e-mail de verdade nem precisam do log de "e-mail não enviado".
vi.spyOn(console, "info").mockImplementation(() => {});
