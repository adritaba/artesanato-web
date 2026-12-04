import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { orderItems, orders, products, type Order, type OrderStatus } from "@/db/schema";
import { reportIncident } from "@/lib/monitoring";
import { notifyOrderStatus } from "@/lib/order-emails";
import { notifyBackInStockForOrder } from "@/lib/stock-alerts";
import type { ShippingOption } from "@/lib/shipping";

export class OutOfStockError extends Error {
  constructor(public readonly productName: string) {
    super(`"${productName}" não está mais disponível na quantidade pedida.`);
    this.name = "OutOfStockError";
  }
}

export type NewOrderInput = {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shipping: {
    zip: string;
    street: string;
    number: string;
    complement?: string;
    district: string;
    city: string;
    state: string;
  };
  /** Forma de entrega já cotada no servidor (resolveShippingOption), nunca o valor vindo do navegador. */
  shippingOption: ShippingOption;
};

export type ReservedItem = {
  productId: number;
  name: string;
  unitPriceCents: number;
  quantity: number;
};

/**
 * Cria o pedido e baixa o estoque na mesma transação.
 * O UPDATE condicional (`stock >= quantidade`) é atômico no Postgres, então dois
 * pedidos simultâneos pela mesma peça única nunca são aceitos juntos.
 */
export async function createOrder(
  input: NewOrderInput,
  items: { productId: number; quantity: number }[],
): Promise<{ order: Order; items: ReservedItem[] }> {
  if (items.length === 0) throw new Error("Pedido sem itens.");
  const option = input.shippingOption;
  if (!Number.isInteger(option.priceCents) || option.priceCents < 0) throw new Error("Frete inválido.");
  const shippingCents = option.priceCents;

  // Ordem fixa de travamento evita deadlock entre pedidos com os mesmos produtos.
  const sorted = [...items].sort((a, b) => a.productId - b.productId);

  return db.transaction(async (tx) => {
    const reserved: ReservedItem[] = [];

    for (const item of sorted) {
      const [row] = await tx
        .update(products)
        .set({ stock: sql`${products.stock} - ${item.quantity}` })
        .where(
          and(
            eq(products.id, item.productId),
            eq(products.active, true),
            gte(products.stock, item.quantity),
          ),
        )
        .returning({ id: products.id, name: products.name, priceCents: products.priceCents });

      if (!row) {
        const [p] = await tx
          .select({ name: products.name })
          .from(products)
          .where(eq(products.id, item.productId));
        throw new OutOfStockError(p?.name ?? `Produto #${item.productId}`); // rollback
      }

      reserved.push({
        productId: row.id,
        name: row.name,
        unitPriceCents: row.priceCents,
        quantity: item.quantity,
      });
    }

    const subtotalCents = reserved.reduce((s, i) => s + i.unitPriceCents * i.quantity, 0);
    const { shipping } = input;

    const [order] = await tx
      .insert(orders)
      .values({
        customerName: input.customerName,
        customerEmail: input.customerEmail,
        customerPhone: input.customerPhone,
        shippingZip: shipping.zip,
        shippingStreet: shipping.street,
        shippingNumber: shipping.number,
        shippingComplement: shipping.complement || null,
        shippingDistrict: shipping.district,
        shippingCity: shipping.city,
        shippingState: shipping.state.toUpperCase(),
        subtotalCents,
        shippingCents,
        shippingService: option.name,
        shippingServiceId: option.serviceId,
        shippingDeliveryDays: option.deliveryDays,
        shippingEstimated: option.estimated,
        totalCents: subtotalCents + shippingCents,
        privacyConsentAt: new Date(),
      })
      .returning();

    await tx.insert(orderItems).values(
      reserved.map((i) => ({
        orderId: order.id,
        productId: i.productId,
        productName: i.name,
        unitPriceCents: i.unitPriceCents,
        quantity: i.quantity,
      })),
    );

    return { order, items: reserved };
  });
}

/**
 * Aplica o status de um pagamento do Mercado Pago a um pedido pendente.
 * Idempotente: pedidos que já saíram de `pending_payment` não mudam.
 *
 * - approved  → paid (se o valor bater com o total do pedido)
 * - cancelled → canceled e devolve o estoque (ex.: Pix ou boleto expirado)
 * - rejected  → nada: o comprador pode tentar outro meio na mesma preferência
 */
export async function applyPaymentStatus(params: {
  orderId: string;
  paymentId: string;
  status: string;
  amountCents: number;
}): Promise<OrderStatus | null> {
  const result = await db.transaction(
    async (tx): Promise<{ status: OrderStatus; becamePaid?: boolean; restocked?: boolean; incident?: string } | null> => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, params.orderId))
      .for("update");
    if (!order) return null;
    if (order.status === "canceled" && params.status === "approved") {
      // Pago depois de expirado: as peças podem já ter sido vendidas. Guarda o pagamento no
      // pedido para o painel mostrá-lo como "requer atenção" (reativar ou estornar no MP).
      if (!order.mpPaymentId) {
        await tx.update(orders).set({ mpPaymentId: params.paymentId }).where(eq(orders.id, order.id));
      }
      return {
        status: order.status,
        incident: `Pagamento ${params.paymentId} aprovado para o pedido cancelado ${order.id}. Reative no painel ou estorne.`,
      };
    }
    if (order.status !== "pending_payment") return { status: order.status };

    if (params.status === "approved") {
      if (params.amountCents < order.totalCents) {
        return {
          status: order.status,
          incident: `Pagamento ${params.paymentId} com valor ${params.amountCents} menor que o pedido ${order.id} (${order.totalCents}).`,
        };
      }
      await tx
        .update(orders)
        .set({ status: "paid", mpPaymentId: params.paymentId })
        .where(eq(orders.id, order.id));
      return { status: "paid", becamePaid: true };
    }

    if (params.status === "cancelled") {
      await cancelAndRestock(tx, order.id);
      return { status: "canceled", restocked: true };
    }

    return { status: order.status };
  });

  // Incidentes que exigem ação humana são reportados depois do commit (o alerta não segura a transação).
  if (result?.incident) {
    await reportIncident(result.incident, {
      area: "payment.incident",
      severity: "critical",
      extra: { orderId: params.orderId, paymentId: params.paymentId },
    });
  }
  // Depois do commit: um webhook repetido não passa por aqui de novo (o pedido já saiu de pending).
  if (result?.becamePaid) await notifyOrderStatus(params.orderId, "paid");
  // Peças de volta ao estoque: avisa quem pediu "avise-me quando chegar".
  if (result?.restocked) await notifyBackInStockForOrder(params.orderId);
  return result?.status ?? null;
}

/**
 * Reativa um pedido cancelado que recebeu pagamento aprovado depois do cancelamento.
 * Reserva o estoque de novo (mesma regra do checkout: só se houver peça disponível) e
 * marca como pago, tudo na mesma transação. Quem chama deve ter conferido o pagamento no MP.
 */
export async function reactivateCanceledOrder(orderId: string, paymentId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
    if (!order || order.status !== "canceled") throw new Error("O pedido não está cancelado.");

    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    for (const item of items.sort((a, b) => a.productId - b.productId)) {
      const [row] = await tx
        .update(products)
        .set({ stock: sql`${products.stock} - ${item.quantity}` })
        .where(and(eq(products.id, item.productId), gte(products.stock, item.quantity)))
        .returning({ id: products.id });
      if (!row) throw new OutOfStockError(item.productName); // rollback
    }

    await tx.update(orders).set({ status: "paid", mpPaymentId: paymentId }).where(eq(orders.id, orderId));
  });
  await notifyOrderStatus(orderId, "paid");
}

/** Cancela um pedido pendente e devolve as peças ao estoque. */
export async function cancelPendingOrder(orderId: string): Promise<void> {
  const restocked = await db.transaction(async (tx) => {
    const [order] = await tx
      .select({ status: orders.status })
      .from(orders)
      .where(eq(orders.id, orderId))
      .for("update");
    if (order?.status !== "pending_payment") return false;
    await cancelAndRestock(tx, orderId);
    return true;
  });
  if (restocked) await notifyBackInStockForOrder(orderId);
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function cancelAndRestock(tx: Tx, orderId: string): Promise<void> {
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  for (const item of items.sort((a, b) => a.productId - b.productId)) {
    await tx
      .update(products)
      .set({ stock: sql`${products.stock} + ${item.quantity}` })
      .where(eq(products.id, item.productId));
  }
  await tx.update(orders).set({ status: "canceled" }).where(eq(orders.id, orderId));
}

// ---------------------------------------------------------------------------
// Painel de administração
// ---------------------------------------------------------------------------

/** Próximo status de um pedido pago, na ordem do fluxo de produção. */
export const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  paid: "in_production",
  in_production: "shipped",
  shipped: "delivered",
};

/**
 * Avança o pedido para o próximo status (pago → em produção → enviado → entregue).
 * O UPDATE só acontece se o pedido ainda estiver em `from`, então dois cliques
 * (ou dois administradores) não pulam etapas. Retorna false se nada mudou.
 */
export async function advanceOrderStatus(
  orderId: string,
  from: OrderStatus,
  /** Ao marcar como enviado: rastreio (opcional), que vai no e-mail ao cliente. */
  tracking?: TrackingInput,
): Promise<boolean> {
  const to = NEXT_STATUS[from];
  if (!to) return false;
  const updated = await db
    .update(orders)
    .set({ status: to, ...(to === "shipped" && tracking ? tracking : {}) })
    .where(and(eq(orders.id, orderId), eq(orders.status, from)))
    .returning({ id: orders.id });
  if (updated.length === 0) return false;
  await notifyOrderStatus(orderId, to);
  return true;
}

export const trackingSchema = z.object({
  trackingCode: z
    .string()
    .trim()
    .max(50, "Código muito longo")
    .transform((v) => (v ? v.toUpperCase() : null)),
  trackingUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^https?:\/\/\S+$/.test(v), "Link inválido (comece com https://)")
    .transform((v) => v || null),
});

export type TrackingInput = z.output<typeof trackingSchema>;

/** Corrige o rastreio de um pedido já enviado (ou entregue). Não reenvia e-mail. */
export async function updateTracking(orderId: string, tracking: TrackingInput): Promise<boolean> {
  const updated = await db
    .update(orders)
    .set(tracking)
    .where(and(eq(orders.id, orderId), inArray(orders.status, ["shipped", "delivered"])))
    .returning({ id: orders.id });
  return updated.length > 0;
}

/** Cancelado, mas com pagamento aprovado depois: precisa de reativação ou estorno. */
const paidAfterCancel = and(eq(orders.status, "canceled"), isNotNull(orders.mpPaymentId));

export async function listOrders(filter?: { status?: OrderStatus; needsAttention?: boolean; limit?: number }) {
  return db
    .select({
      id: orders.id,
      status: orders.status,
      mpPaymentId: orders.mpPaymentId,
      customerName: orders.customerName,
      shippingCity: orders.shippingCity,
      shippingState: orders.shippingState,
      totalCents: orders.totalCents,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .where(filter?.needsAttention ? paidAfterCancel : filter?.status ? eq(orders.status, filter.status) : undefined)
    .orderBy(desc(orders.createdAt))
    .limit(filter?.limit ?? 100);
}

/** Pedidos que já viraram venda (pagamento aprovado). */
/** Pedidos que contam como venda (pagamento aprovado e não cancelado). */
export const SOLD_STATUSES: OrderStatus[] = ["paid", "in_production", "shipped", "delivered"];

export async function getDashboardStats(now = new Date()) {
  // Início do mês no fuso de Brasília (UTC-3, sem horário de verão desde 2019).
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 3));
  if (monthStart > now) monthStart.setUTCMonth(monthStart.getUTCMonth() - 1);

  const byStatus = await db
    .select({ status: orders.status, total: sql<number>`count(*)::int` })
    .from(orders)
    .groupBy(orders.status);
  const countOf = (s: OrderStatus) => byStatus.find((r) => r.status === s)?.total ?? 0;

  const [attention] = await db.select({ total: sql<number>`count(*)::int` }).from(orders).where(paidAfterCancel);

  const [month] = await db
    .select({
      orders: sql<number>`count(*)::int`,
      revenueCents: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int`,
    })
    .from(orders)
    .where(and(inArray(orders.status, SOLD_STATUSES), gte(orders.createdAt, monthStart)));

  const [stock] = await db
    .select({
      active: sql<number>`count(*) filter (where ${products.active})::int`,
      soldOut: sql<number>`count(*) filter (where ${products.active} and ${products.stock} = 0)::int`,
    })
    .from(products);

  return {
    needsAttention: attention.total,
    toProduce: countOf("paid"),
    inProduction: countOf("in_production"),
    shipped: countOf("shipped"),
    pendingPayment: countOf("pending_payment"),
    monthOrders: month.orders,
    monthRevenueCents: month.revenueCents,
    activeProducts: stock.active,
    soldOutProducts: stock.soldOut,
  };
}

export async function getOrderWithItems(orderId: string) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  return { order, items };
}
