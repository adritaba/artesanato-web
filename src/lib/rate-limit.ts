import { lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";

export type RateLimitResult = { allowed: boolean; count: number; retryAfterSeconds: number };

/**
 * Conta uma tentativa para `key` numa janela fixa de `windowSeconds` e diz se passou do `limit`.
 * Um único UPSERT atômico no Postgres: funciona com várias instâncias do app e com
 * requisições simultâneas (o contador nunca "perde" uma tentativa).
 */
export async function hitRateLimit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
  const expired = sql`${rateLimits.windowStart} < now() - make_interval(secs => ${windowSeconds})`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart: sql`now()`, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        // As duas expressões leem a linha ANTIGA, então a janela e o contador reiniciam juntos.
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${expired} then now() else ${rateLimits.windowStart} end`,
      },
    })
    .returning({
      count: rateLimits.count,
      retryAfter: sql<number>`greatest(0, ceil(extract(epoch from (${rateLimits.windowStart} + make_interval(secs => ${windowSeconds}) - now()))))::int`,
    });

  return { allowed: row.count <= limit, count: row.count, retryAfterSeconds: row.retryAfter };
}

/** Apaga contadores antigos (chamado pela rotina de expiração de pedidos). */
export async function pruneRateLimits(olderThanHours = 24): Promise<void> {
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, sql`now() - make_interval(hours => ${olderThanHours})`));
}

/**
 * IP do cliente. No Fly.io, `Fly-Client-IP` é definido pelo proxy (o cliente não consegue forjar).
 * Fora dele, usa X-Real-IP / X-Forwarded-For, que só são confiáveis atrás de um proxy que os reescreve.
 */
export function clientIp(headers: Headers): string {
  return (
    headers.get("fly-client-ip") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "desconhecido"
  );
}
