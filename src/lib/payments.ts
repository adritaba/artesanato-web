import { and, asc, eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { isUuid } from "@/lib/format";
import { getPayment, PREFERENCE_TTL_MINUTES, searchPaymentsByOrder } from "@/lib/mercadopago";
import { pruneRateLimits } from "@/lib/rate-limit";
import { applyPaymentStatus, cancelPendingOrder, OutOfStockError, reactivateCanceledOrder } from "@/lib/orders";
import { reportError } from "@/lib/monitoring";

export type ReactivateResult =
  | { ok: true }
  | { ok: false; reason: "not-eligible" | "payment-not-approved" | "out-of-stock"; detail?: string };

/**
 * Reativa um pedido cancelado que recebeu pagamento depois do cancelamento (painel).
 * Confere de novo no Mercado Pago: o pagamento precisa estar aprovado, ser deste pedido e
 * cobrir o total. Só então reserva o estoque e marca como pago.
 */
export async function reactivatePaidAfterCancel(orderId: string): Promise<ReactivateResult> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order || order.status !== "canceled" || !order.mpPaymentId) return { ok: false, reason: "not-eligible" };

  const payment = await getPayment(order.mpPaymentId);
  const amountCents = Math.round((payment.transaction_amount ?? 0) * 100);
  if (payment.status !== "approved" || payment.external_reference !== order.id || amountCents < order.totalCents) {
    return { ok: false, reason: "payment-not-approved", detail: payment.status ?? undefined };
  }

  try {
    await reactivateCanceledOrder(order.id, order.mpPaymentId);
    return { ok: true };
  } catch (err) {
    if (err instanceof OutOfStockError) return { ok: false, reason: "out-of-stock", detail: err.productName };
    throw err;
  }
}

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

export type PaymentCheck =
  /** Havia pagamento aprovado e o pedido passou a "pago" agora. */
  | { outcome: "confirmed"; paymentId: string }
  /** Pedido cancelado com pagamento aprovado: registrado para reativar ou estornar no painel. */
  | { outcome: "paid-after-cancel"; paymentId: string }
  /** Há pagamento em andamento (Pix/boleto aguardando, em análise). */
  | { outcome: "in-progress"; detail: string }
  /** Nenhum pagamento, ou só recusados/cancelados (o cliente ainda pode tentar outro meio). */
  | { outcome: "not-paid"; detail?: string }
  /** O pedido não precisa de verificação (já pago, ou cancelado com pagamento já registrado). */
  | { outcome: "nothing-to-do" };

/**
 * Verifica no Mercado Pago se um pedido foi pago, procurando os pagamentos pelo
 * external_reference (o id do pedido). Cobre o caso em que nem o retorno do comprador
 * nem o webhook chegaram (ex.: dev sem túnel, cliente fechou a aba).
 *
 * Só PROMOVE o pedido (aprovado → pago). Não cancela nada: pagamento recusado ou Pix vencido
 * ainda permite outra tentativa no mesmo link; quem cancela é a rotina de expiração.
 */
export async function checkOrderPayment(orderId: string): Promise<PaymentCheck> {
  const [order] = await db
    .select({ id: orders.id, status: orders.status, mpPaymentId: orders.mpPaymentId })
    .from(orders)
    .where(eq(orders.id, orderId));
  const needsCheck = order && (order.status === "pending_payment" || (order.status === "canceled" && !order.mpPaymentId));
  if (!needsCheck) return { outcome: "nothing-to-do" };

  const payments = await searchPaymentsByOrder(order.id);
  const approved = payments.find((p) => p.status === "approved" && p.id != null);
  if (approved) {
    const status = await applyPaymentStatus({
      orderId: order.id,
      paymentId: String(approved.id),
      status: "approved",
      amountCents: Math.round((approved.transaction_amount ?? 0) * 100),
    });
    if (status === "paid") return { outcome: "confirmed", paymentId: String(approved.id) };
    if (status === "canceled") return { outcome: "paid-after-cancel", paymentId: String(approved.id) };
    // Aprovado, mas não aplicado (ex.: valor menor que o pedido — fica registrado no log).
    return { outcome: "not-paid", detail: "pagamento aprovado com valor divergente (veja o log)" };
  }

  const open = payments.find((p) => p.status && OPEN_PAYMENT_STATUSES.has(p.status));
  if (open) return { outcome: "in-progress", detail: `${open.payment_method_id ?? "pagamento"} ${open.status}` };

  const last = payments.at(-1);
  return { outcome: "not-paid", detail: last ? `último pagamento: ${last.status} (${last.status_detail})` : undefined };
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

  // Faxina: contadores do limite de requisições com mais de 24 h já não servem para nada.
  await pruneRateLimits().catch((err) => reportError(err, { area: "rate-limit.prune", severity: "warning" }));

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
      await reportError(err, { area: "orders.expire", extra: { orderId: id } });
      result.failed.push(id);
    }
  }

  return result;
}
