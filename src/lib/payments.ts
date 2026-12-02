import { and, asc, eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { isUuid } from "@/lib/format";
import { getPayment, PREFERENCE_TTL_MINUTES, searchPaymentsByOrder } from "@/lib/mercadopago";
import { applyPaymentStatus, cancelPendingOrder } from "@/lib/orders";

/**
 * Busca o pagamento na API do Mercado Pago e atualiza o pedido correspondente.
 * Usado pelo webhook e pela página de retorno do checkout (que cobre o dev local sem túnel).
 */
export async function syncPayment(paymentId: string) {
  const payment = await getPayment(paymentId);
  const orderId = payment.external_reference;
  if (!orderId || !isUuid(orderId) || !payment.status || payment.id == null) return null;

  const status = await applyPaymentStatus({
    orderId,
    paymentId: String(payment.id),
    status: payment.status,
    amountCents: Math.round((payment.transaction_amount ?? 0) * 100),
  });
  return { orderId, status };
}

/**
 * Tempo que um pedido pode ficar em `pending_payment` antes de ser expirado.
 * Fica uma margem acima do prazo da preferência do MP, para não cancelar um
 * pedido cujo comprador ainda está na tela de pagamento.
 */
export const ORDER_HOLD_MINUTES = PREFERENCE_TTL_MINUTES + 30;

/** Pagamentos que ainda podem ser aprovados (ex.: Pix aguardando, boleto não compensado). */
const OPEN_PAYMENT_STATUSES = new Set(["pending", "in_process", "authorized", "in_mediation"]);

export type ExpireResult = {
  checked: number;
  canceled: string[];
  paid: string[];
  keptOpenPayment: string[];
  failed: string[];
};

/**
 * Expira pedidos abandonados e devolve as peças ao estoque.
 *
 * Antes de cancelar, consulta o Mercado Pago pelo `external_reference`:
 * - pagamento aprovado   → marca como pago (recupera webhook perdido);
 * - pagamento em aberto  → mantém a reserva (o MP cancela Pix/boleto vencido,
 *   e o webhook ou a próxima execução devolve o estoque);
 * - nenhum / só recusados → cancela e devolve o estoque.
 *
 * Idempotente: pode rodar quantas vezes quiser (ex.: a cada 15 minutos).
 */
export async function expireStaleOrders(options?: {
  olderThanMinutes?: number;
  limit?: number;
  /** Substituível em testes; por padrão consulta a API do Mercado Pago. */
  searchPayments?: typeof searchPaymentsByOrder;
}): Promise<ExpireResult> {
  const searchPayments = options?.searchPayments ?? searchPaymentsByOrder;
  const olderThan = options?.olderThanMinutes ?? ORDER_HOLD_MINUTES;
  const cutoff = new Date(Date.now() - olderThan * 60_000);

  const stale = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.status, "pending_payment"), lt(orders.createdAt, cutoff)))
    .orderBy(asc(orders.createdAt))
    .limit(options?.limit ?? 50);

  const result: ExpireResult = {
    checked: stale.length,
    canceled: [],
    paid: [],
    keptOpenPayment: [],
    failed: [],
  };

  for (const { id } of stale) {
    try {
      const payments = await searchPayments(id);

      const approved = payments.find((p) => p.status === "approved");
      if (approved?.id != null) {
        const status = await applyPaymentStatus({
          orderId: id,
          paymentId: String(approved.id),
          status: "approved",
          amountCents: Math.round((approved.transaction_amount ?? 0) * 100),
        });
        if (status === "paid") result.paid.push(id);
        continue;
      }

      if (payments.some((p) => p.status && OPEN_PAYMENT_STATUSES.has(p.status))) {
        result.keptOpenPayment.push(id);
        continue;
      }

      await cancelPendingOrder(id);
      result.canceled.push(id);
    } catch (err) {
      // Na dúvida, não cancela: tenta de novo na próxima execução.
      console.error(`Falha ao expirar o pedido ${id}`, err);
      result.failed.push(id);
    }
  }

  return result;
}
