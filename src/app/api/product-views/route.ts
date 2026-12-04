import type { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { reportError } from "@/lib/monitoring";
import { clientIp, hitRateLimit } from "@/lib/rate-limit";
import { isBotUserAgent, recordProductView } from "@/lib/stats";

export const dynamic = "force-dynamic";

const MAX_BYTES = 1024;
const bodySchema = z.object({ productId: z.number().int().positive() });

/**
 * Conta uma visualização da página de um produto (chamada por src/components/product-view-tracker.tsx).
 * É pública: tem limite por IP e ignora robôs e administradores logados, para não inflar o ranking.
 * Responde 204 mesmo quando não conta, para não dar pistas a quem tenta manipular.
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return new Response(null, { status: 413 });

  let productId: number;
  try {
    productId = bodySchema.parse(JSON.parse(raw)).productId;
  } catch {
    return new Response(null, { status: 400 });
  }

  if (isBotUserAgent(req.headers.get("user-agent"))) return new Response(null, { status: 204 });

  try {
    const limit = await hitRateLimit(`product-views:${clientIp(req.headers)}`, 60, 10 * 60);
    if (!limit.allowed) return new Response(null, { status: 204 });

    // Quem administra a loja visita as próprias páginas o tempo todo: não conta.
    if (req.cookies.getAll().some((c) => c.name.includes("session_token"))) {
      const session = await auth().api.getSession({ headers: req.headers });
      if (session) return new Response(null, { status: 204 });
    }

    await recordProductView(productId);
  } catch (err) {
    // Estatística não é crítica: registra e segue sem atrapalhar o cliente.
    await reportError(err, { area: "stats.product-view", severity: "warning", extra: { productId } });
  }
  return new Response(null, { status: 204 });
}
