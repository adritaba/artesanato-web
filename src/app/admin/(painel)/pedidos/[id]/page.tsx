import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { formatBRL, formatDateTime, isUuid, ORDER_STATUS_LABEL } from "@/lib/format";
import { getOrderWithItems, NEXT_STATUS } from "@/lib/orders";
import { StatusBadge } from "../../status-badge";
import { advanceStatus, cancelOrder } from "../actions";

export const metadata: Metadata = { title: "Pedido" };

type Props = { params: Promise<{ id: string }> };

const ADVANCE_LABEL = {
  paid: "Iniciar produção",
  in_production: "Marcar como enviado",
  shipped: "Marcar como entregue",
} as const;

export default async function AdminOrderPage({ params }: Props) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const data = await getOrderWithItems(id);
  if (!data) notFound();
  const { order, items } = data;

  const next = NEXT_STATUS[order.status];
  const advanceLabel = order.status in ADVANCE_LABEL ? ADVANCE_LABEL[order.status as keyof typeof ADVANCE_LABEL] : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/pedidos" className="text-sm text-ink/60 hover:underline">
            ← Pedidos
          </Link>
          <h1 className="font-serif text-3xl">Pedido {order.id.slice(0, 8)}</h1>
          <p className="font-mono text-xs text-ink/60">{order.id}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <section className="flex flex-wrap items-center gap-3 rounded-lg border border-sand-200 bg-white p-4">
        {next && advanceLabel && (
          <form action={advanceStatus}>
            <input type="hidden" name="orderId" value={order.id} />
            <input type="hidden" name="from" value={order.status} />
            <button type="submit" className="btn">
              {advanceLabel} → {ORDER_STATUS_LABEL[next]}
            </button>
          </form>
        )}
        {order.status === "pending_payment" && (
          <form action={cancelOrder}>
            <input type="hidden" name="orderId" value={order.id} />
            <button type="submit" className="btn-ghost text-red-700">
              Cancelar pedido e devolver estoque
            </button>
          </form>
        )}
        {order.status === "pending_payment" && (
          <p className="text-sm text-ink/60">Sem pagamento, o pedido expira sozinho após 90 minutos.</p>
        )}
        {order.status === "delivered" && <p className="text-sm text-ink/70">Pedido concluído.</p>}
        {order.status === "canceled" && <p className="text-sm text-ink/70">Pedido cancelado; o estoque foi devolvido.</p>}
        {order.status !== "pending_payment" && order.status !== "canceled" && (
          <p className="w-full text-xs text-ink/60">
            Estornos de pedidos pagos são feitos no painel do Mercado Pago
            {order.mpPaymentId ? ` (pagamento ${order.mpPaymentId})` : ""}.
          </p>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-1 rounded-lg border border-sand-200 bg-white p-4 text-sm">
          <h2 className="mb-2 font-medium">Cliente</h2>
          <p>{order.customerName}</p>
          <p>
            <a href={`mailto:${order.customerEmail}`} className="text-clay-700 hover:underline">
              {order.customerEmail}
            </a>
          </p>
          <p>{order.customerPhone}</p>
          <p className="pt-2 text-xs text-ink/60">Pedido feito em {formatDateTime(order.createdAt)}</p>
        </section>
        <section className="space-y-1 rounded-lg border border-sand-200 bg-white p-4 text-sm">
          <h2 className="mb-2 font-medium">Entrega</h2>
          <p>
            {order.shippingStreet}, {order.shippingNumber}
            {order.shippingComplement ? ` — ${order.shippingComplement}` : ""}
          </p>
          <p>{order.shippingDistrict}</p>
          <p>
            {order.shippingCity}/{order.shippingState}
          </p>
          <p>CEP {order.shippingZip}</p>
        </section>
      </div>

      <section className="rounded-lg border border-sand-200 bg-white text-sm">
        <h2 className="border-b border-sand-200 px-4 py-3 font-medium">Itens</h2>
        <ul className="divide-y divide-sand-200">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between px-4 py-2">
              <span>
                {i.quantity}× {i.productName}
              </span>
              <span>{formatBRL(i.unitPriceCents * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-1 border-t border-sand-200 px-4 py-3">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{formatBRL(order.subtotalCents)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Frete ({order.shippingState})</dt>
            <dd>{formatBRL(order.shippingCents)}</dd>
          </div>
          <div className="flex justify-between font-medium">
            <dt>Total</dt>
            <dd>{formatBRL(order.totalCents)}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
