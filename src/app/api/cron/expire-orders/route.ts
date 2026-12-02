import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { expireStaleOrders } from "@/lib/payments";

// Sempre executa no servidor, sem cache.
export const dynamic = "force-dynamic";

/**
 * Expira pedidos abandonados. Para ser chamada por um agendador externo
 * (ex.: a cada 15 minutos) com o cabeçalho `Authorization: Bearer <CRON_SECRET>`.
 */
export async function POST(req: NextRequest) {
  const secret = env().CRON_SECRET;
  if (!secret) return new Response(null, { status: 404 });

  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response("não autorizado", { status: 401 });
  }

  const result = await expireStaleOrders();
  return Response.json(result);
}
