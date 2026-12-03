import type { NextRequest } from "next/server";
import { z } from "zod";
import { verifyWebhookSignature } from "@/lib/mercadopago";
import { syncPayment } from "@/lib/payments";
import { reportError } from "@/lib/monitoring";

const bodySchema = z
  .object({
    type: z.string().optional(),
    data: z.object({ id: z.union([z.string(), z.number()]) }).optional(),
  })
  .loose();

export async function POST(req: NextRequest) {
  let body: z.infer<typeof bodySchema> = {};
  try {
    const parsed = bodySchema.safeParse(await req.json());
    if (parsed.success) body = parsed.data;
  } catch {
    // corpo vazio ou inválido: tenta pelos query params
  }

  const params = req.nextUrl.searchParams;
  const type = params.get("type") ?? body.type;
  const dataId = params.get("data.id") ?? (body.data ? String(body.data.id) : null);

  // Outros tópicos (merchant_order etc.) não interessam por enquanto.
  if (type !== "payment" || !dataId) return new Response(null, { status: 200 });

  const valid = verifyWebhookSignature({
    xSignature: req.headers.get("x-signature"),
    xRequestId: req.headers.get("x-request-id"),
    dataId,
  });
  if (!valid) return new Response("assinatura inválida", { status: 401 });

  try {
    await syncPayment(dataId);
    return new Response(null, { status: 200 });
  } catch (err) {
    await reportError(err, { area: "webhook.mercadopago", severity: "critical", extra: { paymentId: dataId } });
    // 500 faz o Mercado Pago reenviar a notificação.
    return new Response(null, { status: 500 });
  }
}
