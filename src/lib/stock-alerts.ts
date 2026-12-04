import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { orderItems, products, stockAlerts } from "@/db/schema";
import { sendEmail } from "@/lib/email";
import { appUrl } from "@/lib/env";
import { formatBRL } from "@/lib/format";
import { reportError } from "@/lib/monitoring";

export const stockAlertSchema = z.object({
  productId: z.coerce.number().int().positive(),
  // Limpa antes de validar: o autocompletar do celular costuma deixar um espaço no fim.
  email: z.string().trim().toLowerCase().max(200).pipe(z.email("E-mail inválido")),
  consent: z.literal("on", { error: "É preciso aceitar para receber o aviso" }),
});

export type SubscribeResult = "subscribed" | "already" | "in_stock" | "not_found";

/**
 * Registra o pedido de aviso. Idempotente por produto + e-mail: pedir de novo reativa um aviso
 * já enviado (a peça esgotou outra vez).
 */
export async function subscribeStockAlert(productId: number, email: string): Promise<SubscribeResult> {
  const [product] = await db
    .select({ stock: products.stock })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.active, true)));
  if (!product) return "not_found";
  if (product.stock > 0) return "in_stock";

  const [row] = await db
    .insert(stockAlerts)
    .values({ productId, email, consentAt: new Date() })
    .onConflictDoUpdate({
      target: [stockAlerts.productId, stockAlerts.email],
      set: { notifiedAt: null, consentAt: new Date() },
      // Só reativa avisos já enviados; um aviso ainda pendente fica como está.
      setWhere: sql`${stockAlerts.notifiedAt} is not null`,
    })
    .returning({ id: stockAlerts.id });
  return row ? "subscribed" : "already";
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function buildBackInStockEmail(product: { name: string; slug: string; priceCents: number }) {
  const url = appUrl(`/produtos/${product.slug}`);
  const subject = `Chegou: ${product.name}`;
  const text = [
    `Boa notícia! A peça "${product.name}" está disponível de novo por ${formatBRL(product.priceCents)}.`,
    "",
    "Peças feitas à mão costumam ser únicas, então vale garantir logo:",
    url,
    "",
    "Você recebeu este e-mail porque pediu para ser avisado(a) quando a peça voltasse. Este é o único aviso.",
    "Ateliê — artesanato feito à mão",
  ].join("\n");
  const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#faf7f2;font-family:Arial,sans-serif;color:#2b2420;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;padding:24px;">
    <tr><td>
      <h1 style="font-family:Georgia,serif;font-size:24px;color:#8a4b2d;margin:0 0 16px;">Chegou!</h1>
      <p>A peça <strong>${escapeHtml(product.name)}</strong> está disponível de novo por <strong>${formatBRL(product.priceCents)}</strong>.</p>
      <p>Peças feitas à mão costumam ser únicas, então vale garantir logo.</p>
      <p style="margin:24px 0;"><a href="${url}" style="background:#9a5230;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;">Ver a peça</a></p>
      <p style="font-size:12px;color:#6b625c;">Você recebeu este e-mail porque pediu para ser avisado(a) quando a peça voltasse. Este é o único aviso.</p>
      <p style="font-size:12px;color:#6b625c;margin-top:16px;">Ateliê — artesanato feito à mão</p>
    </td></tr>
  </table>
</body></html>`;
  return { subject, html, text };
}

/**
 * Avisa quem pediu, se a peça estiver ativa e com estoque. Cada aviso é marcado como enviado
 * antes de mandar o e-mail (se duas chamadas correrem juntas, só uma envia).
 * Nunca lança: chamar depois de devolver estoque (painel ou pedido cancelado).
 * @returns quantos avisos foram enviados.
 */
export async function notifyBackInStock(productId: number): Promise<number> {
  try {
    const [product] = await db
      .select({ name: products.name, slug: products.slug, priceCents: products.priceCents })
      .from(products)
      .where(and(eq(products.id, productId), eq(products.active, true), gt(products.stock, 0)));
    if (!product) return 0;

    const claimed = await db
      .update(stockAlerts)
      .set({ notifiedAt: new Date() })
      .where(and(eq(stockAlerts.productId, productId), isNull(stockAlerts.notifiedAt)))
      .returning({ id: stockAlerts.id, email: stockAlerts.email });

    const message = buildBackInStockEmail(product);
    let sent = 0;
    for (const alert of claimed) {
      try {
        await sendEmail({ to: alert.email, ...message, idempotencyKey: `avise-me-${alert.id}-${Date.now()}` });
        sent += 1;
      } catch (err) {
        // Devolve para a fila: tenta de novo na próxima vez que o estoque mudar.
        await db.update(stockAlerts).set({ notifiedAt: null }).where(eq(stockAlerts.id, alert.id));
        await reportError(err, { area: "email.stock-alert", extra: { productId, alertId: alert.id } });
      }
    }
    return sent;
  } catch (err) {
    await reportError(err, { area: "stock-alert", extra: { productId } });
    return 0;
  }
}

/** Avisa sobre as peças de um pedido cancelado, que voltaram ao estoque. */
export async function notifyBackInStockForOrder(orderId: string): Promise<void> {
  try {
    const items = await db
      .selectDistinct({ productId: orderItems.productId })
      .from(orderItems)
      .where(eq(orderItems.orderId, orderId));
    for (const { productId } of items) await notifyBackInStock(productId);
  } catch (err) {
    await reportError(err, { area: "stock-alert", extra: { orderId } });
  }
}

/** Quantos aguardam aviso por produto (painel). */
export async function pendingAlertCounts(productIds: number[]): Promise<Map<number, number>> {
  if (productIds.length === 0) return new Map();
  const rows = await db
    .select({ productId: stockAlerts.productId, total: sql<number>`count(*)::int` })
    .from(stockAlerts)
    .where(and(inArray(stockAlerts.productId, productIds), isNull(stockAlerts.notifiedAt)))
    .groupBy(stockAlerts.productId);
  return new Map(rows.map((r) => [r.productId, r.total]));
}

/** Pedidos de aviso de um produto (painel), os pendentes primeiro. */
export async function listStockAlerts(productId: number) {
  return db
    .select()
    .from(stockAlerts)
    .where(eq(stockAlerts.productId, productId))
    .orderBy(sql`${stockAlerts.notifiedAt} is not null`, sql`${stockAlerts.createdAt} desc`);
}
