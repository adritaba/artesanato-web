import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, products, type Order, type OrderStatus } from "@/db/schema";
import { shippingCostCents } from "@/lib/shipping";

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
  const shippingCents = shippingCostCents(input.shipping.state);
  if (shippingCents === null) throw new Error(`UF inválida: ${input.shipping.state}`);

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
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, params.orderId))
      .for("update");
    if (!order) return null;
    if (order.status === "canceled" && params.status === "approved") {
      // Pago depois de expirado: as peças podem já ter sido vendidas. Exige ação manual
      // (reativar o pedido se houver estoque, ou estornar no painel do MP).
      console.error(
        `ATENÇÃO: pagamento ${params.paymentId} aprovado para o pedido cancelado ${order.id}. Verifique estoque ou estorne.`,
      );
      return order.status;
    }
    if (order.status !== "pending_payment") return order.status;

    if (params.status === "approved") {
      if (params.amountCents < order.totalCents) {
        console.error(
          `Pagamento ${params.paymentId} com valor ${params.amountCents} menor que o pedido ${order.id} (${order.totalCents}).`,
        );
        return order.status;
      }
      await tx
        .update(orders)
        .set({ status: "paid", mpPaymentId: params.paymentId })
        .where(eq(orders.id, order.id));
      return "paid";
    }

    if (params.status === "cancelled") {
      await cancelAndRestock(tx, order.id);
      return "canceled";
    }

    return order.status;
  });
}

/** Cancela um pedido pendente e devolve as peças ao estoque. */
export async function cancelPendingOrder(orderId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [order] = await tx
      .select({ status: orders.status })
      .from(orders)
      .where(eq(orders.id, orderId))
      .for("update");
    if (order?.status === "pending_payment") await cancelAndRestock(tx, orderId);
  });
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

export async function getOrderWithItems(orderId: string) {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  return { order, items };
}
