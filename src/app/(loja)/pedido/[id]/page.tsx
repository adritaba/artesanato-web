import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MascotMessage } from "@/components/mascot";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { formatBRL, isUuid, ORDER_STATUS_LABEL } from "@/lib/format";
import { getOrderWithItems } from "@/lib/orders";
import { checkOrderPayment, syncPayment } from "@/lib/payments";
import { reportError } from "@/lib/monitoring";
import { orderShippingLabel } from "@/lib/shipping";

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
      await reportError(err, { area: "payment.sync-return", extra: { orderId: id, paymentId } });
    }
  }

  let data = await getOrderWithItems(id);
  if (!data) notFound();

  // Sem payment_id (cliente fechou a aba, voltou depois, webhook não chegou): procura no MP
  // os pagamentos deste pedido. Só promove para "pago"; falha na consulta não quebra a página.
  if (data.order.status === "pending_payment") {
    try {
      const check = await checkOrderPayment(id);
      if (check.outcome === "confirmed") data = (await getOrderWithItems(id)) ?? data;
    } catch (err) {
      await reportError(err, { area: "payment.check", extra: { orderId: id } });
    }
  }
  const { order, items } = data;
  const paidAfterCancel = order.status === "canceled" && !!order.mpPaymentId;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-serif text-3xl">Pedido recebido</h1>
        <p className="text-sm text-muted-foreground">Nº {order.id}</p>
      </div>

      {order.status !== "pending_payment" && order.status !== "canceled" && (
        <MascotMessage pose="wave" mood="excited">
          <p className="font-medium">Oba, pagamento confirmado!</p>
          <p className="text-muted-foreground">Obrigado por escolher uma peça feita à mão. Avisamos por e-mail a cada etapa.</p>
        </MascotMessage>
      )}

      <Alert variant={order.status === "canceled" && !paidAfterCancel ? "destructive" : "default"}>
        <AlertTitle>Status: {ORDER_STATUS_LABEL[order.status]}</AlertTitle>
        {order.status === "pending_payment" && (
          <AlertDescription>
            <p>Ainda não recebemos a confirmação do pagamento. Pix e boleto podem levar alguns minutos.</p>
            <Button asChild variant="outline" size="sm" className="mt-2">
              <Link href={`/pedido/${order.id}`}>Já paguei — atualizar</Link>
            </Button>
          </AlertDescription>
        )}
        {paidAfterCancel && (
          <AlertDescription>
            Recebemos o seu pagamento depois que o pedido expirou. Vamos verificar a disponibilidade das peças e entrar
            em contato por e-mail.
          </AlertDescription>
        )}
      </Alert>

      {(order.status === "shipped" || order.status === "delivered") && (order.trackingCode || order.trackingUrl) && (
        <Card size="sm">
          <CardHeader>
            <CardTitle>Rastreio da entrega</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3 text-sm">
            {order.trackingCode && (
              <p>
                Código: <span className="font-mono font-medium">{order.trackingCode}</span>
              </p>
            )}
            {order.trackingUrl && (
              <Button asChild size="sm">
                <a href={order.trackingUrl} target="_blank" rel="noopener noreferrer">
                  Rastrear entrega
                </a>
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Itens</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {items.map((i) => (
            <p key={i.id} className="flex justify-between">
              <span>
                {i.quantity}× {i.productName}
              </span>
              <span>{formatBRL(i.unitPriceCents * i.quantity)}</span>
            </p>
          ))}
          <p className="flex justify-between">
            <span>{orderShippingLabel(order)}</span>
            <span>{formatBRL(order.shippingCents)}</span>
          </p>
          <Separator />
          <p className="flex justify-between text-base font-medium">
            <span>Total</span>
            <span>{formatBRL(order.totalCents)}</span>
          </p>
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">
        Entrega em: {order.shippingStreet}, {order.shippingNumber}
        {order.shippingComplement ? ` — ${order.shippingComplement}` : ""}, {order.shippingDistrict},{" "}
        {order.shippingCity}/{order.shippingState}, CEP {order.shippingZip}
      </p>

      <Button asChild variant="ghost">
        <Link href="/">← Voltar à loja</Link>
      </Button>
    </div>
  );
}
