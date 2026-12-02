"use server";

import { revalidatePath } from "next/cache";
import { orderStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { isUuid } from "@/lib/format";
import { advanceOrderStatus, cancelPendingOrder } from "@/lib/orders";

function readOrderId(formData: FormData): string | null {
  const id = String(formData.get("orderId") ?? "");
  return isUuid(id) ? id : null;
}

/** Avança o pedido para a próxima etapa (pago → em produção → enviado → entregue). */
export async function advanceStatus(formData: FormData): Promise<void> {
  const { user } = await requireAdmin();
  const orderId = readOrderId(formData);
  const from = orderStatus.enumValues.find((s) => s === formData.get("from"));
  if (!orderId || !from) return;

  const changed = await advanceOrderStatus(orderId, from);
  if (changed) console.info(`Pedido ${orderId}: ${from} → próximo status por ${user.email}`);
  revalidatePath(`/admin/pedidos/${orderId}`);
  revalidatePath("/admin/pedidos");
}

/** Cancela um pedido ainda não pago e devolve as peças ao estoque. */
export async function cancelOrder(formData: FormData): Promise<void> {
  const { user } = await requireAdmin();
  const orderId = readOrderId(formData);
  if (!orderId) return;

  await cancelPendingOrder(orderId); // só age se o pedido ainda estiver em pending_payment
  console.info(`Pedido ${orderId}: cancelado manualmente por ${user.email}`);
  revalidatePath(`/admin/pedidos/${orderId}`);
  revalidatePath("/admin/pedidos");
}
