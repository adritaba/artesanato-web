import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatBRL, isUuid, ORDER_STATUS_LABEL } from "@/lib/format";
import { getOrderWithItems } from "@/lib/orders";
import { syncPayment } from "@/lib/payments";

export const metadata: Metadata = { title: "Seu pedido", robots: { index: false } };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function OrderPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  // Ao voltar do Checkout Pro, o MP envia payment_id. Confirmamos o status direto
  // na API do MP; isso também faz o fluxo funcionar em dev, sem webhook.
  const paymentId = (await searchParams).payment_id;
  if (typeof paymentId === "string" && /^\d+$/.test(paymentId)) {
    try {
      await syncPayment(paymentId);
    } catch (err) {
      console.error("Falha ao sincronizar pagamento no retorno", err);
    }
  }

  const data = await getOrderWithItems(id);
  if (!data) notFound();
  const { order, items } = data;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-serif text-3xl">Pedido recebido</h1>
        <p className="text-sm text-ink/60">Nº {order.id}</p>
      </div>

      <p className="rounded-md bg-sand-100 p-4">
        Status: <strong>{ORDER_STATUS_LABEL[order.status]}</strong>
        {order.status === "pending_payment" &&
          " — se você pagou com Pix ou boleto, a confirmação pode levar alguns minutos."}
      </p>

      <ul className="divide-y divide-sand-200 rounded-lg border border-sand-200 bg-white text-sm">
        {items.map((i) => (
          <li key={i.id} className="flex justify-between p-3">
            <span>
              {i.quantity}× {i.productName}
            </span>
            <span>{formatBRL(i.unitPriceCents * i.quantity)}</span>
          </li>
        ))}
        <li className="flex justify-between p-3">
          <span>Frete ({order.shippingState})</span>
          <span>{formatBRL(order.shippingCents)}</span>
        </li>
        <li className="flex justify-between p-3 font-medium">
          <span>Total</span>
          <span>{formatBRL(order.totalCents)}</span>
        </li>
      </ul>

      <p className="text-sm text-ink/70">
        Entrega em: {order.shippingStreet}, {order.shippingNumber}
        {order.shippingComplement ? ` — ${order.shippingComplement}` : ""}, {order.shippingDistrict},{" "}
        {order.shippingCity}/{order.shippingState}, CEP {order.shippingZip}
      </p>

      <Link href="/" className="btn-ghost">
        ← Voltar à loja
      </Link>
    </div>
  );
}
