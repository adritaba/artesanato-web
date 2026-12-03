import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { orderItems, orders, products } from "@/db/schema";
import {
  advanceOrderStatus,
  applyPaymentStatus,
  cancelPendingOrder,
  createOrder,
  OutOfStockError,
  reactivateCanceledOrder,
} from "@/lib/orders";
import { expireStaleOrders } from "@/lib/payments";
import { createProduct, monitorLines, orderInput } from "./helpers";

const stockOf = async (id: number) => (await db.select().from(products).where(eq(products.id, id)))[0].stock;
const orderOf = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0];

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => errorSpy.mockRestore());

describe("createOrder", () => {
  it("reserva o estoque e grava totais e a forma de entrega", async () => {
    const a = await createProduct({ priceCents: 8990, stock: 2 });
    const b = await createProduct({ priceCents: 1000, stock: 5 });
    const option = { id: "me-1", serviceId: 1, name: "Correios PAC", priceCents: 2150, deliveryDays: 6, estimated: false };

    const { order, items } = await createOrder(orderInput({ shippingOption: option }), [
      { productId: a.id, quantity: 2 },
      { productId: b.id, quantity: 3 },
    ]);

    expect(order.status).toBe("pending_payment");
    expect(order.subtotalCents).toBe(8990 * 2 + 1000 * 3);
    expect(order.shippingCents).toBe(2150);
    expect(order.totalCents).toBe(8990 * 2 + 1000 * 3 + 2150);
    expect(order).toMatchObject({
      shippingService: "Correios PAC",
      shippingServiceId: 1,
      shippingDeliveryDays: 6,
      shippingEstimated: false,
    });
    expect(items).toHaveLength(2);
    expect(await stockOf(a.id)).toBe(0);
    expect(await stockOf(b.id)).toBe(2);
    expect(await db.select().from(orderItems).where(eq(orderItems.orderId, order.id))).toHaveLength(2);
  });

  it("não vende além do estoque e desfaz a reserva das outras peças (rollback)", async () => {
    const before = (await db.select().from(orders)).length;
    const ok = await createProduct({ stock: 3 });
    const unique = await createProduct({ name: "Vaso único", stock: 1 });

    await expect(
      createOrder(orderInput(), [
        { productId: ok.id, quantity: 1 },
        { productId: unique.id, quantity: 2 },
      ]),
    ).rejects.toThrow(OutOfStockError);

    expect(await stockOf(ok.id)).toBe(3);
    expect(await stockOf(unique.id)).toBe(1);
    expect(await db.select().from(orders)).toHaveLength(before);
  });

  it("a segunda compra da mesma peça única falha", async () => {
    const p = await createProduct({ stock: 1 });
    await createOrder(orderInput(), [{ productId: p.id, quantity: 1 }]);
    await expect(createOrder(orderInput(), [{ productId: p.id, quantity: 1 }])).rejects.toThrow(/não está mais disponível/);
  });

  it("não vende produto inativo", async () => {
    const p = await createProduct({ active: false, stock: 5 });
    await expect(createOrder(orderInput(), [{ productId: p.id, quantity: 1 }])).rejects.toThrow(OutOfStockError);
  });

  it("recusa pedido sem itens ou com frete inválido", async () => {
    await expect(createOrder(orderInput(), [])).rejects.toThrow(/sem itens/);
    const p = await createProduct();
    const bad = orderInput({ shippingOption: { ...orderInput().shippingOption, priceCents: -1 } });
    await expect(createOrder(bad, [{ productId: p.id, quantity: 1 }])).rejects.toThrow(/Frete inválido/);
  });
});

describe("applyPaymentStatus", () => {
  async function pendingOrder(stock = 1) {
    const p = await createProduct({ stock, priceCents: 5000 });
    const { order } = await createOrder(orderInput(), [{ productId: p.id, quantity: 1 }]);
    return { order, product: p };
  }

  it("aprovado com o valor certo → pago (idempotente)", async () => {
    const { order } = await pendingOrder();
    const args = { orderId: order.id, paymentId: "123", status: "approved", amountCents: order.totalCents };
    expect(await applyPaymentStatus(args)).toBe("paid");
    expect(await applyPaymentStatus(args)).toBe("paid");
    expect((await orderOf(order.id)).mpPaymentId).toBe("123");
  });

  it("aprovado com valor menor → continua pendente e gera alerta crítico", async () => {
    const { order } = await pendingOrder();
    const status = await applyPaymentStatus({ orderId: order.id, paymentId: "9", status: "approved", amountCents: 100 });
    expect(status).toBe("pending_payment");
    const [line] = monitorLines(errorSpy);
    expect(line).toMatchObject({ area: "payment.incident", severity: "critical" });
  });

  it("cancelado → cancela e devolve o estoque", async () => {
    const { order, product } = await pendingOrder();
    expect(await stockOf(product.id)).toBe(0);
    expect(await applyPaymentStatus({ orderId: order.id, paymentId: "1", status: "cancelled", amountCents: 0 })).toBe(
      "canceled",
    );
    expect(await stockOf(product.id)).toBe(1);
  });

  it("recusado → nada muda (o cliente pode tentar outro meio)", async () => {
    const { order } = await pendingOrder();
    expect(await applyPaymentStatus({ orderId: order.id, paymentId: "1", status: "rejected", amountCents: 0 })).toBe(
      "pending_payment",
    );
  });

  it("pago depois de cancelado → guarda o pagamento, alerta e permite reativar", async () => {
    const { order, product } = await pendingOrder();
    await cancelPendingOrder(order.id);
    const status = await applyPaymentStatus({
      orderId: order.id,
      paymentId: "777",
      status: "approved",
      amountCents: order.totalCents,
    });
    expect(status).toBe("canceled");
    expect((await orderOf(order.id)).mpPaymentId).toBe("777");
    expect(monitorLines(errorSpy).some((l) => l.area === "payment.incident")).toBe(true);

    await reactivateCanceledOrder(order.id, "777");
    expect((await orderOf(order.id)).status).toBe("paid");
    expect(await stockOf(product.id)).toBe(0);
  });

  it("reativação falha sem estoque", async () => {
    const { order, product } = await pendingOrder();
    await cancelPendingOrder(order.id);
    await db.update(products).set({ stock: 0 }).where(eq(products.id, product.id));
    await expect(reactivateCanceledOrder(order.id, "1")).rejects.toThrow(OutOfStockError);
    expect((await orderOf(order.id)).status).toBe("canceled");
  });

  it("pedido inexistente → null", async () => {
    expect(
      await applyPaymentStatus({
        orderId: "00000000-0000-0000-0000-000000000000",
        paymentId: "1",
        status: "approved",
        amountCents: 1,
      }),
    ).toBeNull();
  });
});

describe("advanceOrderStatus", () => {
  it("segue pago → em produção → enviado (com rastreio) → entregue, sem pular etapas", async () => {
    const p = await createProduct();
    const { order } = await createOrder(orderInput(), [{ productId: p.id, quantity: 1 }]);
    await applyPaymentStatus({ orderId: order.id, paymentId: "1", status: "approved", amountCents: order.totalCents });

    expect(await advanceOrderStatus(order.id, "shipped")).toBe(false); // ainda está "paid"
    expect(await advanceOrderStatus(order.id, "paid")).toBe(true);
    expect(await advanceOrderStatus(order.id, "paid")).toBe(false); // clique duplo
    expect(await advanceOrderStatus(order.id, "in_production", { trackingCode: "AA123BR", trackingUrl: null })).toBe(true);
    expect((await orderOf(order.id)).trackingCode).toBe("AA123BR");
    expect(await advanceOrderStatus(order.id, "shipped")).toBe(true);
    expect((await orderOf(order.id)).status).toBe("delivered");
  });
});

describe("expireStaleOrders", () => {
  /** Cria um pedido pendente com data antiga. */
  async function staleOrder() {
    const p = await createProduct();
    const { order } = await createOrder(orderInput(), [{ productId: p.id, quantity: 1 }]);
    await db
      .update(orders)
      .set({ createdAt: sql`now() - interval '3 hours'` })
      .where(eq(orders.id, order.id));
    return { order, product: p };
  }

  it("aprovado → pago; em aberto → mantém; sem pagamento → cancela; erro → tenta depois", async () => {
    const paid = await staleOrder();
    const open = await staleOrder();
    const none = await staleOrder();
    const broken = await staleOrder();
    // Pedido recente não é tocado.
    const recentProduct = await createProduct();
    const recent = await createOrder(orderInput(), [{ productId: recentProduct.id, quantity: 1 }]);

    const searchPayments = vi.fn(async (orderId: string) => {
      if (orderId === paid.order.id) return [{ id: 50001, status: "approved", transaction_amount: paid.order.totalCents / 100 }];
      if (orderId === open.order.id) return [{ id: 50002, status: "pending" }];
      if (orderId === broken.order.id) throw new Error("MP fora do ar");
      return [];
    });

    const result = await expireStaleOrders({ searchPayments: searchPayments as never });

    expect(result.checked).toBe(4);
    expect(result.paid).toEqual([paid.order.id]);
    expect(result.keptOpenPayment).toEqual([open.order.id]);
    expect(result.canceled).toEqual([none.order.id]);
    expect(result.failed).toEqual([broken.order.id]);
    expect(await stockOf(none.product.id)).toBe(1);
    expect(await stockOf(open.product.id)).toBe(0);
    expect((await orderOf(recent.order.id)).status).toBe("pending_payment");
    expect(monitorLines(errorSpy).some((l) => l.area === "orders.expire")).toBe(true);
  });
});
