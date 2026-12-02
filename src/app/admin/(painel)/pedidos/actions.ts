"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { orderStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { isUuid } from "@/lib/format";
import {
  advanceOrderStatus,
  cancelPendingOrder,
  trackingSchema,
  updateTracking,
  type TrackingInput,
} from "@/lib/orders";
import { checkOrderPayment, reactivatePaidAfterCancel } from "@/lib/payments";

function readOrderId(formData: FormData): string | null {
  const id = String(formData.get("orderId") ?? "");
  return isUuid(id) ? id : null;
}

function refresh(orderId: string) {
  revalidatePath(`/admin/pedidos/${orderId}`);
  revalidatePath("/admin/pedidos");
  revalidatePath("/admin");
}

/** Avança o pedido para a próxima etapa (pago → em produção → enviado → entregue). Avisa o cliente por e-mail. */
export async function advanceStatus(formData: FormData): Promise<void> {
  const { user } = await requireAdmin();
  const orderId = readOrderId(formData);
  const from = orderStatus.enumValues.find((s) => s === formData.get("from"));
  if (!orderId || !from) return;

  // Ao marcar como enviado, o formulário traz o rastreio (opcional).
  let tracking: TrackingInput | undefined;
  if (from === "in_production") {
    const parsed = parseTracking(formData);
    if (!parsed.ok) redirect(`/admin/pedidos/${orderId}?${new URLSearchParams({ rastreio: parsed.error })}`);
    tracking = parsed.data;
  }

  const changed = await advanceOrderStatus(orderId, from, tracking);
  if (changed) console.info(`Pedido ${orderId}: ${from} → próximo status por ${user.email}`);
  refresh(orderId);
}

function parseTracking(formData: FormData): { ok: true; data: TrackingInput } | { ok: false; error: string } {
  const parsed = trackingSchema.safeParse({
    trackingCode: String(formData.get("trackingCode") ?? ""),
    trackingUrl: String(formData.get("trackingUrl") ?? ""),
  });
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: parsed.error.issues[0].message };
}

/** Corrige o código/link de rastreio de um pedido já enviado. */
export async function saveTracking(formData: FormData): Promise<void> {
  await requireAdmin();
  const orderId = readOrderId(formData);
  if (!orderId) return;
  const parsed = parseTracking(formData);
  if (!parsed.ok) redirect(`/admin/pedidos/${orderId}?${new URLSearchParams({ rastreio: parsed.error })}`);
  await updateTracking(orderId, parsed.data);
  refresh(orderId);
  redirect(`/admin/pedidos/${orderId}?rastreio=ok`);
}

/** Cancela um pedido ainda não pago e devolve as peças ao estoque. */
export async function cancelOrder(formData: FormData): Promise<void> {
  const { user } = await requireAdmin();
  const orderId = readOrderId(formData);
  if (!orderId) return;

  await cancelPendingOrder(orderId); // só age se o pedido ainda estiver em pending_payment
  console.info(`Pedido ${orderId}: cancelado manualmente por ${user.email}`);
  refresh(orderId);
}

/** Procura no Mercado Pago os pagamentos do pedido e aplica o resultado (só promove para pago). */
export async function verifyPayment(formData: FormData): Promise<void> {
  await requireAdmin();
  const orderId = readOrderId(formData);
  if (!orderId) return;

  const check = await checkOrderPayment(orderId);
  refresh(orderId);
  const query = new URLSearchParams({
    verificacao: check.outcome,
    ...("detail" in check && check.detail ? { detalhe: check.detail } : {}),
    ...("paymentId" in check ? { pagamento: check.paymentId } : {}),
  });
  redirect(`/admin/pedidos/${orderId}?${query}`);
}

/** Reativa um pedido cancelado que foi pago depois (reserva o estoque de novo e marca como pago). */
export async function reactivateOrder(formData: FormData): Promise<void> {
  const { user } = await requireAdmin();
  const orderId = readOrderId(formData);
  if (!orderId) return;

  const result = await reactivatePaidAfterCancel(orderId);
  refresh(orderId);
  if (result.ok) {
    console.info(`Pedido ${orderId}: reativado por ${user.email}`);
    redirect(`/admin/pedidos/${orderId}?reativado=1`);
  }
  const query = new URLSearchParams({ erro: result.reason, ...(result.detail ? { detalhe: result.detail } : {}) });
  redirect(`/admin/pedidos/${orderId}?${query}`);
}
