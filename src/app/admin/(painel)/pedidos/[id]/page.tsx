import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmActionForm } from "@/components/confirm-action-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireAdmin } from "@/lib/auth";
import { formatBRL, formatDateTime, isUuid, ORDER_STATUS_LABEL } from "@/lib/format";
import { getOrderWithItems, NEXT_STATUS } from "@/lib/orders";
import { checkOrderPayment, type PaymentCheck } from "@/lib/payments";
import { StatusBadge } from "../../status-badge";
import { advanceStatus, cancelOrder, reactivateOrder, saveTracking, verifyPayment } from "../actions";
import { reportError } from "@/lib/monitoring";
import { orderShippingLabel } from "@/lib/shipping";

export const metadata: Metadata = { title: "Pedido" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    reativado?: string;
    erro?: string;
    detalhe?: string;
    verificacao?: PaymentCheck["outcome"];
    pagamento?: string;
    rastreio?: string;
  }>;
};

function TrackingFields({ code, url }: { code?: string | null; url?: string | null }) {
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="trackingCode">Código de rastreio</Label>
        <Input id="trackingCode" name="trackingCode" defaultValue={code ?? ""} placeholder="AA123456789BR" maxLength={50} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="trackingUrl">Link de rastreio</Label>
        <Input
          id="trackingUrl"
          name="trackingUrl"
          type="url"
          defaultValue={url ?? ""}
          placeholder="https://… (site da transportadora ou Melhor Envio)"
          maxLength={500}
        />
      </div>
    </>
  );
}

const VERIFY_RESULT: Record<PaymentCheck["outcome"], { title: string; text: (detail?: string, payment?: string) => string; warn?: boolean }> = {
  confirmed: {
    title: "Pagamento confirmado",
    text: (_, p) => `O Mercado Pago tem um pagamento aprovado${p ? ` (${p})` : ""}. O pedido passou para Pago e o cliente foi avisado por e-mail.`,
  },
  "paid-after-cancel": {
    title: "Pagamento encontrado depois do cancelamento",
    text: (_, p) => `Há um pagamento aprovado${p ? ` (${p})` : ""} para este pedido cancelado. Reative ou estorne no Mercado Pago.`,
    warn: true,
  },
  "in-progress": {
    title: "Pagamento em andamento",
    text: (d) => `O Mercado Pago ainda não aprovou${d ? ` (${d})` : ""}. Pix e boleto podem levar alguns minutos.`,
  },
  "not-paid": {
    title: "Nenhum pagamento aprovado",
    text: (d) => `O Mercado Pago não tem pagamento aprovado para este pedido${d ? ` — ${d}` : ""}.`,
  },
  "nothing-to-do": { title: "Nada a verificar", text: () => "O pedido já está com o pagamento resolvido." },
};

const ADVANCE_LABEL = {
  paid: "Iniciar produção",
  in_production: "Marcar como enviado",
  shipped: "Marcar como entregue",
} as const;

const REACTIVATE_ERROR: Record<string, (detail?: string) => string> = {
  "out-of-stock": (d) =>
    `Não há mais estoque${d ? ` de "${d}"` : ""}: a peça foi vendida depois do cancelamento. Estorne o pagamento no Mercado Pago.`,
  "payment-not-approved": (d) =>
    `O pagamento não está mais aprovado no Mercado Pago${d ? ` (status: ${d})` : ""}. Nada foi alterado.`,
  "not-eligible": () => "Este pedido não pode ser reativado.",
};

export default async function AdminOrderPage({ params, searchParams }: Props) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let data = await getOrderWithItems(id);
  if (!data) notFound();
  const query = await searchParams;

  // Pedido pendente: confere no MP ao abrir (cobre webhook perdido). O botão abaixo faz o mesmo sob demanda.
  if (data.order.status === "pending_payment" && !query.verificacao) {
    try {
      const check = await checkOrderPayment(id);
      if (check.outcome === "confirmed") data = (await getOrderWithItems(id)) ?? data;
    } catch (err) {
      await reportError(err, { area: "payment.check", extra: { orderId: id } });
    }
  }
  const { order, items } = data;
  const verify = query.verificacao ? VERIFY_RESULT[query.verificacao] : undefined;
  const canVerify = order.status === "pending_payment" || (order.status === "canceled" && !order.mpPaymentId);

  const next = NEXT_STATUS[order.status];
  const advanceLabel = order.status in ADVANCE_LABEL ? ADVANCE_LABEL[order.status as keyof typeof ADVANCE_LABEL] : null;
  const paidAfterCancel = order.status === "canceled" && !!order.mpPaymentId;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Button asChild variant="link" className="px-0">
            <Link href="/admin/pedidos">← Pedidos</Link>
          </Button>
          <h1 className="font-serif text-3xl">Pedido {order.id.slice(0, 8)}</h1>
          <p className="font-mono text-xs text-muted-foreground">{order.id}</p>
        </div>
        <StatusBadge status={order.status} paidAfterCancel={paidAfterCancel} />
      </div>

      {query.rastreio === "ok" && (
        <Alert>
          <AlertTitle>Rastreio salvo</AlertTitle>
        </Alert>
      )}
      {query.rastreio && query.rastreio !== "ok" && (
        <Alert variant="destructive">
          <AlertTitle>Rastreio não salvo</AlertTitle>
          <AlertDescription>{query.rastreio}</AlertDescription>
        </Alert>
      )}
      {verify && (
        <Alert variant={verify.warn ? "destructive" : "default"}>
          <AlertTitle>{verify.title}</AlertTitle>
          <AlertDescription>{verify.text(query.detalhe, query.pagamento)}</AlertDescription>
        </Alert>
      )}
      {query.reativado === "1" && (
        <Alert>
          <AlertTitle>Pedido reativado</AlertTitle>
          <AlertDescription>O estoque foi reservado de novo e o cliente foi avisado por e-mail.</AlertDescription>
        </Alert>
      )}
      {query.erro && (
        <Alert variant="destructive">
          <AlertTitle>Não foi possível reativar</AlertTitle>
          <AlertDescription>{(REACTIVATE_ERROR[query.erro] ?? REACTIVATE_ERROR["not-eligible"])(query.detalhe)}</AlertDescription>
        </Alert>
      )}

      {paidAfterCancel && (
        <Alert variant="destructive">
          <AlertTitle>Pagamento aprovado depois do cancelamento</AlertTitle>
          <AlertDescription>
            <p>
              O pedido expirou (as peças voltaram ao estoque) e o cliente pagou depois — pagamento {order.mpPaymentId}.
              Reative para reservar as peças de novo e seguir com a produção; se não houver mais estoque, estorne no
              Mercado Pago.
            </p>
            <div className="mt-3">
              <ConfirmActionForm
                action={reactivateOrder}
                fields={{ orderId: order.id }}
                label="Reativar pedido"
                title="Reativar este pedido?"
                description="O pagamento será conferido no Mercado Pago, as peças serão reservadas de novo e o pedido passa para Pago. O cliente recebe um e-mail."
                confirmLabel="Reativar"
              />
            </div>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3">
          {next && advanceLabel && order.status !== "in_production" && (
            <form action={advanceStatus}>
              <input type="hidden" name="orderId" value={order.id} />
              <input type="hidden" name="from" value={order.status} />
              <Button type="submit">
                {advanceLabel} → {ORDER_STATUS_LABEL[next]}
              </Button>
            </form>
          )}
          {order.status === "in_production" && (
            <form action={advanceStatus} className="grid w-full gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
              <input type="hidden" name="orderId" value={order.id} />
              <input type="hidden" name="from" value={order.status} />
              <TrackingFields />
              <Button type="submit">Marcar como enviado → Enviado</Button>
              <p className="text-xs text-muted-foreground sm:col-span-3">
                Rastreio opcional: o código e o link vão no e-mail de envio e na página do pedido do cliente.
              </p>
            </form>
          )}
          {canVerify && (
            <form action={verifyPayment}>
              <input type="hidden" name="orderId" value={order.id} />
              <Button type="submit" variant="outline">
                Verificar pagamento no Mercado Pago
              </Button>
            </form>
          )}
          {order.status === "pending_payment" && (
            <>
              <ConfirmActionForm
                action={cancelOrder}
                fields={{ orderId: order.id }}
                label="Cancelar pedido e devolver estoque"
                title="Cancelar este pedido?"
                description="As peças voltam ao estoque. Se o cliente pagar depois, o pedido aparecerá como pago após cancelar."
                confirmLabel="Cancelar pedido"
                variant="destructive"
              />
              <p className="text-sm text-muted-foreground">Sem pagamento, o pedido expira sozinho após 90 minutos.</p>
            </>
          )}
          {order.status === "delivered" && <p className="text-sm text-muted-foreground">Pedido concluído.</p>}
          {order.status === "canceled" && !paidAfterCancel && (
            <p className="text-sm text-muted-foreground">Pedido cancelado; o estoque foi devolvido.</p>
          )}
          {next && (
            <p className="w-full text-xs text-muted-foreground">
              Cada mudança de status envia um e-mail ao cliente. Estornos de pedidos pagos são feitos no painel do
              Mercado Pago{order.mpPaymentId ? ` (pagamento ${order.mpPaymentId})` : ""}.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Cliente</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>{order.customerName}</p>
            <p>
              <a href={`mailto:${order.customerEmail}`} className="text-clay-700 hover:underline">
                {order.customerEmail}
              </a>
            </p>
            <p>{order.customerPhone}</p>
            <p className="pt-2 text-xs text-muted-foreground">Pedido feito em {formatDateTime(order.createdAt)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Entrega</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>
              {order.shippingStreet}, {order.shippingNumber}
              {order.shippingComplement ? ` — ${order.shippingComplement}` : ""}
            </p>
            <p>{order.shippingDistrict}</p>
            <p>
              {order.shippingCity}/{order.shippingState}
            </p>
            <p>CEP {order.shippingZip}</p>
          </CardContent>
        </Card>
      </div>

      {(order.status === "shipped" || order.status === "delivered") && (
        <Card>
          <CardHeader>
            <CardTitle>Rastreio</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={saveTracking} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
              <input type="hidden" name="orderId" value={order.id} />
              <TrackingFields code={order.trackingCode} url={order.trackingUrl} />
              <Button type="submit" variant="outline">
                Salvar rastreio
              </Button>
              <p className="text-xs text-muted-foreground sm:col-span-3">
                Corrigir aqui não reenvia o e-mail; o cliente vê o rastreio atualizado na página do pedido.
              </p>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Itens</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <ul className="divide-y">
            {items.map((i) => (
              <li key={i.id} className="flex justify-between py-2">
                <span>
                  {i.quantity}× {i.productName}
                </span>
                <span>{formatBRL(i.unitPriceCents * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-2 space-y-1 border-t pt-3">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd>{formatBRL(order.subtotalCents)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>
                {orderShippingLabel(order)}
                {order.shippingEstimated && <span className="text-xs text-muted-foreground"> (tabela fixa)</span>}
              </dt>
              <dd>{formatBRL(order.shippingCents)}</dd>
            </div>
            <div className="flex justify-between font-medium">
              <dt>Total</dt>
              <dd>{formatBRL(order.totalCents)}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
