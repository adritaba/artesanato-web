import type { NextRequest } from "next/server";
import { z } from "zod";
import { reportError } from "@/lib/monitoring";
import { clientIp, hitRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024;

const bodySchema = z.object({
  message: z.string().max(1000),
  name: z.string().max(100).optional(),
  stack: z.string().max(4000).optional(),
  path: z.string().max(300),
});

/**
 * Recebe erros que aconteceram no navegador (src/components/error-reporter.ts) e os registra
 * no monitoramento. É pública, então tem limite por IP e tamanho máximo.
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return new Response(null, { status: 413 });

  const limit = await hitRateLimit(`client-errors:${clientIp(req.headers)}`, 20, 10 * 60);
  if (!limit.allowed) return new Response(null, { status: 429 });

  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(JSON.parse(raw));
  } catch {
    return new Response(null, { status: 400 });
  }

  const err = new Error(parsed.message);
  err.name = parsed.name ?? "ClientError";
  err.stack = parsed.stack;
  await reportError(err, {
    area: "client",
    severity: "error",
    extra: { path: parsed.path.split("?")[0], userAgent: req.headers.get("user-agent")?.slice(0, 200) },
  });
  return new Response(null, { status: 204 });
}
