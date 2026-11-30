import { isUuid } from "@/lib/format";
import { getPayment } from "@/lib/mercadopago";
import { applyPaymentStatus } from "@/lib/orders";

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
