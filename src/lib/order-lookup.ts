import { and, desc, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { orders, type Order } from "@/db/schema";
import { sendEmail } from "@/lib/email";
import { appUrl } from "@/lib/env";
import { formatBRL, formatDateTime, ORDER_STATUS_LABEL } from "@/lib/format";

/** "e60b80a8", "#E60B80A8" ou o id completo → prefixo em minúsculas (8 a 36 caracteres). null se inválido. */
export function normalizeOrderNumber(value: string): string | null {
  const v = value.trim().toLowerCase().replace(/^#/, "");
  return /^[0-9a-f]{8}(-?[0-9a-f-]{0,28})?$/.test(v) && v.length <= 36 ? v : null;
}

const sameEmail = (email: string) => sql`lower(trim(${orders.customerEmail})) = ${email.trim().toLowerCase()}`;

/**
 * Acha o pedido pelo e-mail + número (os 8 primeiros caracteres, como aparecem nos e-mails,
 * ou o id completo). Os dois precisam bater: só o número não basta.
 */
export async function findOrderByEmailAndNumber(email: string, number: string): Promise<string | null> {
  const prefix = normalizeOrderNumber(number);
  if (!prefix || !email.trim()) return null;
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(sameEmail(email), sql`${orders.id}::text like ${prefix + "%"}`))
    .orderBy(desc(orders.createdAt))
    .limit(1);
  return row?.id ?? null;
}

/** Pedidos do e-mail no último ano, mais recentes primeiro (no máximo 20). */
export async function listOrdersByEmail(email: string): Promise<Order[]> {
  return db
    .select()
    .from(orders)
    .where(and(sameEmail(email), gte(orders.createdAt, sql`now() - interval '1 year'`)))
    .orderBy(desc(orders.createdAt))
    .limit(20);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function buildOrderListEmail(list: Order[]) {
  const rows = list.map((o) => ({
    shortId: o.id.slice(0, 8),
    date: formatDateTime(o.createdAt),
    status: ORDER_STATUS_LABEL[o.status],
    total: formatBRL(o.totalCents),
    url: appUrl(`/pedido/${o.id}`),
  }));
  const subject = "Seus pedidos no Ateliê";
  const text = [
    "Estes são os seus pedidos do último ano. Clique para ver os detalhes e o rastreio:",
    "",
    ...rows.map((r) => `Pedido ${r.shortId} — ${r.date} — ${r.status} — ${r.total}\n${r.url}`),
    "",
    "Se não foi você quem pediu esta lista, pode ignorar este e-mail.",
    "Ateliê — artesanato feito à mão",
  ].join("\n");
  const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#faf7f2;font-family:Arial,sans-serif;color:#2b2420;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;padding:24px;">
    <tr><td>
      <h1 style="font-family:Georgia,serif;font-size:24px;color:#8a4b2d;margin:0 0 16px;">Seus pedidos</h1>
      <p>Estes são os seus pedidos do último ano. Clique para ver os detalhes e o rastreio:</p>
      ${rows
        .map(
          (r) => `<p style="margin:12px 0;padding:12px;background:#fff;border:1px solid #eadfce;border-radius:8px;">
        <a href="${r.url}" style="color:#9a5230;font-weight:bold;">Pedido ${escapeHtml(r.shortId)}</a><br>
        <span style="font-size:13px;color:#6b625c;">${escapeHtml(r.date)} · ${escapeHtml(r.status)} · ${escapeHtml(r.total)}</span>
      </p>`,
        )
        .join("\n")}
      <p style="font-size:12px;color:#6b625c;">Se não foi você quem pediu esta lista, pode ignorar este e-mail.</p>
      <p style="font-size:12px;color:#6b625c;margin-top:16px;">Ateliê — artesanato feito à mão</p>
    </td></tr>
  </table>
</body></html>`;
  return { subject, html, text };
}

/**
 * Envia a lista de pedidos para o próprio e-mail. Sem pedidos, não envia nada.
 * Quem chama responde a mesma mensagem nos dois casos, para não revelar quem é cliente.
 */
export async function sendOrderListEmail(email: string): Promise<boolean> {
  const list = await listOrdersByEmail(email);
  if (list.length === 0) return false;
  await sendEmail({ to: list[0].customerEmail, ...buildOrderListEmail(list) });
  return true;
}
