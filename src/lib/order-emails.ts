import { eq } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, type Order, type OrderItem, type OrderStatus } from "@/db/schema";
import { sendEmail } from "@/lib/email";
import { appUrl } from "@/lib/env";
import { formatBRL } from "@/lib/format";
import { reportError } from "@/lib/monitoring";
import { orderShippingLabel } from "@/lib/shipping";

/** Status que geram e-mail ao cliente, com o texto de cada um. */
const COPY: Partial<Record<OrderStatus, { subject: string; title: string; body: (o: Order) => string }>> = {
  paid: {
    subject: "Pagamento confirmado",
    title: "Recebemos o seu pagamento",
    body: () => "Obrigado pela compra! Agora é com a gente: vamos preparar as suas peças com cuidado e avisamos a cada etapa.",
  },
  in_production: {
    subject: "Seu pedido está em produção",
    title: "Suas peças estão sendo preparadas",
    body: () => "Começamos a preparar o seu pedido. Avisamos assim que ele for enviado.",
  },
  shipped: {
    subject: "Seu pedido foi enviado",
    title: "Seu pedido está a caminho",
    body: (o) =>
      `Ele saiu para entrega em ${o.shippingCity}/${o.shippingState}.` +
      (o.trackingCode ? ` Código de rastreio: ${o.trackingCode}.` : ""),
  },
  delivered: {
    subject: "Pedido entregue",
    title: "Seu pedido foi entregue",
    body: () => "Esperamos que você goste das peças! Qualquer dúvida, é só responder este e-mail.",
  },
};

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function buildOrderEmail(order: Order, items: OrderItem[], status: OrderStatus) {
  const copy = COPY[status];
  if (!copy) return null;

  const shortId = order.id.slice(0, 8);
  const link = appUrl(`/pedido/${order.id}`);
  const firstName = order.customerName.split(" ")[0];
  const lines = items.map((i) => ({ label: `${i.quantity}× ${i.productName}`, value: formatBRL(i.unitPriceCents * i.quantity) }));
  // Link de rastreio só no e-mail de envio, e só se o painel informou um.
  const trackingUrl = status === "shipped" ? order.trackingUrl : null;
  const totals = [
    { label: orderShippingLabel(order), value: formatBRL(order.shippingCents) },
    { label: "Total", value: formatBRL(order.totalCents) },
  ];

  const text = [
    `Olá, ${firstName}!`,
    "",
    `${copy.title}.`,
    copy.body(order),
    "",
    `Pedido ${shortId}`,
    ...lines.map((l) => `- ${l.label}: ${l.value}`),
    ...totals.map((t) => `${t.label}: ${t.value}`),
    "",
    ...(trackingUrl ? [`Rastreie a entrega: ${trackingUrl}`] : []),
    `Acompanhe o pedido: ${link}`,
    "",
    "Ateliê — artesanato feito à mão",
  ].join("\n");

  const row = (l: { label: string; value: string }, bold = false) =>
    `<tr><td style="padding:6px 0;${bold ? "font-weight:bold;" : ""}">${escapeHtml(l.label)}</td>` +
    `<td style="padding:6px 0;text-align:right;${bold ? "font-weight:bold;" : ""}">${escapeHtml(l.value)}</td></tr>`;

  const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#fbf8f3;font-family:Arial,Helvetica,sans-serif;color:#2b2420;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf8f3;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e8dcc6;border-radius:8px;padding:24px;">
        <tr><td style="font-family:Georgia,serif;font-size:24px;color:#7c4126;padding-bottom:16px;">Ateliê</td></tr>
        <tr><td style="font-size:15px;line-height:1.5;">
          <p style="margin:0 0 12px;">Olá, ${escapeHtml(firstName)}!</p>
          <p style="margin:0 0 4px;font-size:18px;font-weight:bold;">${escapeHtml(copy.title)}</p>
          <p style="margin:0 0 20px;">${escapeHtml(copy.body(order))}</p>
        </td></tr>
        <tr><td style="font-size:14px;">
          <p style="margin:0 0 4px;color:#6b625c;">Pedido ${shortId}</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e8dcc6;border-bottom:1px solid #e8dcc6;">
            ${lines.map((l) => row(l)).join("")}
          </table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${row(totals[0])}${row(totals[1], true)}
          </table>
        </td></tr>
        <tr><td style="padding-top:20px;">
          ${trackingUrl ? `<a href="${escapeHtml(trackingUrl)}" style="display:inline-block;background:#9a5230;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;font-size:14px;margin-right:8px;">Rastrear entrega</a>` : ""}
          <a href="${escapeHtml(link)}" style="display:inline-block;${trackingUrl ? "border:1px solid #9a5230;color:#9a5230;" : "background:#9a5230;color:#ffffff;"}text-decoration:none;padding:10px 18px;border-radius:6px;font-size:14px;">Acompanhar pedido</a>
        </td></tr>
      </table>
      <p style="font-size:12px;color:#6b625c;margin-top:16px;">Ateliê — artesanato feito à mão</p>
    </td></tr>
  </table>
</body></html>`;

  return { subject: `${copy.subject} — pedido ${shortId}`, html, text };
}

/**
 * Avisa o cliente de que o pedido mudou de status. Chamar DEPOIS de confirmar a mudança no banco.
 * Nunca lança: falha no e-mail não pode desfazer pagamento nem fazer o MP reenviar o webhook.
 */
export async function notifyOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  try {
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
    if (!order) return;
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    const email = buildOrderEmail(order, items, status);
    if (!email) return;
    await sendEmail({ to: order.customerEmail, ...email, idempotencyKey: `pedido-${order.id}-${status}` });
  } catch (err) {
    await reportError(err, { area: "email.order", extra: { orderId, status } });
  }
}
