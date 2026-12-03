import { createHmac, timingSafeEqual } from "node:crypto";
import { MercadoPagoConfig, Payment, Preference } from "mercadopago";
import type { Order } from "@/db/schema";
import { appUrl, env, isPublicHttps } from "@/lib/env";
import type { ReservedItem } from "@/lib/orders";
import { orderShippingLabel } from "@/lib/shipping";

function client() {
  return new MercadoPagoConfig({ accessToken: env().MP_ACCESS_TOKEN });
}

/** Por quanto tempo o link de pagamento (preferência) aceita novos pagamentos. */
export const PREFERENCE_TTL_MINUTES = 60;

/** Cria a preferência do Checkout Pro (página de pagamento hospedada pelo Mercado Pago). */
export async function createPreference(
  order: Order,
  items: ReservedItem[],
): Promise<{ id: string; initPoint: string }> {
  const orderUrl = appUrl(`/pedido/${order.id}`);
  const publicUrl = isPublicHttps();

  const pref = await new Preference(client()).create({
    body: {
      external_reference: order.id,
      // O frete vai como item para que transaction_amount do pagamento seja o total do pedido.
      items: [
        ...items.map((i) => ({
          id: String(i.productId),
          title: i.name,
          quantity: i.quantity,
          unit_price: i.unitPriceCents / 100,
          currency_id: "BRL",
        })),
        {
          id: "frete",
          title: orderShippingLabel(order),
          quantity: 1,
          unit_price: order.shippingCents / 100,
          currency_id: "BRL",
        },
      ],
      payer: { name: order.customerName, email: order.customerEmail },
      back_urls: { success: orderUrl, pending: orderUrl, failure: orderUrl },
      // Fecha o link antes de o pedido ser expirado (ver expireStaleOrders),
      // para ninguém começar a pagar um pedido prestes a ser cancelado.
      expires: true,
      expiration_date_to: new Date(
        order.createdAt.getTime() + PREFERENCE_TTL_MINUTES * 60_000,
      ).toISOString(),
      // O MP rejeita auto_return e notification_url apontando para localhost.
      ...(publicUrl
        ? {
            auto_return: "approved",
            notification_url: appUrl("/api/webhooks/mercadopago"),
          }
        : {}),
    },
    requestOptions: { idempotencyKey: order.id },
  });

  if (!pref.id || !pref.init_point) throw new Error("Mercado Pago não retornou a preferência.");
  return { id: pref.id, initPoint: pref.init_point };
}

export async function getPayment(paymentId: string) {
  return new Payment(client()).get({ id: paymentId });
}

/** Todos os pagamentos criados para um pedido (external_reference = id do pedido). */
export async function searchPaymentsByOrder(orderId: string) {
  const res = await new Payment(client()).search({
    options: { external_reference: orderId, limit: 50 },
  });
  return res.results ?? [];
}

/**
 * Valida o cabeçalho x-signature dos webhooks do Mercado Pago.
 * Sem MP_WEBHOOK_SECRET configurado (dev), aceita tudo: o status é sempre
 * confirmado consultando a API do MP, nunca lido do corpo da notificação.
 */
export function verifyWebhookSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string;
}): boolean {
  const secret = env().MP_WEBHOOK_SECRET;
  if (!secret) return true;
  if (!params.xSignature) return false;

  const parts = Object.fromEntries(
    params.xSignature.split(",").map((p) => {
      const [k, ...v] = p.trim().split("=");
      return [k, v.join("=")];
    }),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;

  const dataId = /^[a-z0-9]+$/i.test(params.dataId) ? params.dataId.toLowerCase() : params.dataId;
  let manifest = `id:${dataId};`;
  if (params.xRequestId) manifest += `request-id:${params.xRequestId};`;
  manifest += `ts:${ts};`;

  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}
