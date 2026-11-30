import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { withStrictSsl } from "./url";

// Reaproveita o pool entre recargas do `next dev`.
const globalForDb = globalThis as unknown as { pgPool?: Pool };

export const pool =
  globalForDb.pgPool ??
  new Pool({
    // Neon pooled (-pooler): o app roda como servidor Node de longa duração.
    connectionString: withStrictSsl(process.env.DATABASE_URL),
    max: 5,
  });

if (process.env.NODE_ENV !== "production") globalForDb.pgPool = pool;

export const db = drizzle(pool, { schema });
