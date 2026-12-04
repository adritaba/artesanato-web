import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { orderItems, orders, products, stockAlerts } from "@/db/schema";
import { formatPhone, suggestEmail } from "@/lib/contact-input";
import { findOrderByEmailAndNumber, listOrdersByEmail, normalizeOrderNumber } from "@/lib/order-lookup";
import { cancelPendingOrder, createOrder } from "@/lib/orders";
import { notifyBackInStock, stockAlertSchema, subscribeStockAlert } from "@/lib/stock-alerts";
import { createProduct, orderInput } from "./helpers";

beforeEach(async () => {
  await db.delete(stockAlerts);
  await db.delete(orderItems);
  await db.delete(orders);
  await db.delete(products);
});

afterEach(() => vi.restoreAllMocks());

/** E-mails "enviados": sem RESEND_API_KEY, o sendEmail só registra no console.info. */
function sentEmails(spy: { mock: { calls: unknown[][] } }): string[] {
  return spy.mock.calls.map((c) => String(c[0])).filter((l) => l.includes("[e-mail não enviado"));
}

describe("telefone e e-mail no checkout", () => {
  it("aplica a máscara de telefone", () => {
    expect(formatPhone("3")).toBe("(3");
    expect(formatPhone("31")).toBe("(31");
    expect(formatPhone("319")).toBe("(31) 9");
    expect(formatPhone("3133334444")).toBe("(31) 3333-4444");
    expect(formatPhone("31999998888")).toBe("(31) 99999-8888");
    expect(formatPhone("+55 31 99999-8888")).toBe("(31) 99999-8888");
    expect(formatPhone("3199999888877")).toBe("(31) 99999-8888");
    expect(formatPhone("")).toBe("");
  });

  it("sugere a correção de domínios digitados errado", () => {
    expect(suggestEmail("maria@gmial.com")).toBe("maria@gmail.com");
    expect(suggestEmail("maria@gmail.con")).toBe("maria@gmail.com");
    expect(suggestEmail("Maria@hotmal.com")).toBe("maria@hotmail.com");
    expect(suggestEmail("joao@yahoo.com.bt")).toBe("joao@yahoo.com.br");
    expect(suggestEmail("joao@outlok.com")).toBe("joao@outlook.com");
    expect(suggestEmail("maria@gmail.com")).toBeNull();
    expect(suggestEmail("contato@meuateliê.com.br")).toBeNull();
    expect(suggestEmail("ana@empresa.com.br")).toBeNull();
    expect(suggestEmail("sem-arroba")).toBeNull();
  });
});

describe("avise-me quando chegar", () => {
  it("valida o formulário e normaliza o e-mail", () => {
    const ok = stockAlertSchema.parse({ productId: "3", email: "Maria@Example.com ", consent: "on" });
    expect(ok).toEqual({ productId: 3, email: "maria@example.com", consent: "on" });
    expect(stockAlertSchema.safeParse({ productId: "3", email: "x", consent: "on" }).success).toBe(false);
    expect(stockAlertSchema.safeParse({ productId: "3", email: "a@b.com" }).success).toBe(false);
  });

  it("só aceita peça esgotada e não duplica o pedido", async () => {
    const esgotada = await createProduct({ stock: 0 });
    const disponivel = await createProduct({ stock: 2 });
    expect(await subscribeStockAlert(esgotada.id, "a@example.com")).toBe("subscribed");
    expect(await subscribeStockAlert(esgotada.id, "a@example.com")).toBe("already");
    expect(await subscribeStockAlert(disponivel.id, "a@example.com")).toBe("in_stock");
    expect(await subscribeStockAlert(999_999, "a@example.com")).toBe("not_found");
    expect(await db.select().from(stockAlerts)).toHaveLength(1);
  });

  it("avisa uma única vez quando a peça volta ao estoque", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const p = await createProduct({ stock: 0, name: "Vaso azul" });
    await subscribeStockAlert(p.id, "a@example.com");
    await subscribeStockAlert(p.id, "b@example.com");

    expect(await notifyBackInStock(p.id)).toBe(0); // ainda esgotada: ninguém é avisado

    await db.update(products).set({ stock: 1 }).where(eq(products.id, p.id));
    expect(await notifyBackInStock(p.id)).toBe(2);
    expect(sentEmails(info).filter((l) => l.includes("Chegou: Vaso azul"))).toHaveLength(2);
    expect(await notifyBackInStock(p.id)).toBe(0); // não repete

    // Esgotou de novo e a pessoa pediu outra vez: o aviso é reativado.
    await db.update(products).set({ stock: 0 }).where(eq(products.id, p.id));
    expect(await subscribeStockAlert(p.id, "a@example.com")).toBe("subscribed");
  });

  it("avisa quando um pedido pendente é cancelado e devolve a peça única", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const p = await createProduct({ stock: 1, name: "Colar único" });
    const { order } = await createOrder(orderInput(), [{ productId: p.id, quantity: 1 }]);
    expect(await subscribeStockAlert(p.id, "fila@example.com")).toBe("subscribed"); // esgotou com a reserva

    await cancelPendingOrder(order.id);
    expect(sentEmails(info).some((l) => l.includes("fila@example.com") && l.includes("Chegou: Colar único"))).toBe(true);
    const [alert] = await db.select().from(stockAlerts);
    expect(alert.notifiedAt).not.toBeNull();
  });
});

describe("consultar meus pedidos", () => {
  it("normaliza o número do pedido", () => {
    expect(normalizeOrderNumber(" #E60B80A8 ")).toBe("e60b80a8");
    expect(normalizeOrderNumber("e60b80a8-5c80-4028-bcdf-3fbf5f946cbf")).toBe("e60b80a8-5c80-4028-bcdf-3fbf5f946cbf");
    expect(normalizeOrderNumber("e60b")).toBeNull();
    expect(normalizeOrderNumber("xyz12345")).toBeNull();
    expect(normalizeOrderNumber("e60b80a8'; drop")).toBeNull();
  });

  it("acha o pedido só com e-mail + número que batem", async () => {
    const p = await createProduct({ stock: 5 });
    const { order } = await createOrder(orderInput({ customerEmail: "Maria@Example.com" }), [{ productId: p.id, quantity: 1 }]);
    const short = order.id.slice(0, 8);

    expect(await findOrderByEmailAndNumber("maria@example.com", short)).toBe(order.id);
    expect(await findOrderByEmailAndNumber(" MARIA@example.com ", short.toUpperCase())).toBe(order.id);
    expect(await findOrderByEmailAndNumber("maria@example.com", order.id)).toBe(order.id);
    expect(await findOrderByEmailAndNumber("outra@example.com", short)).toBeNull();
    expect(await findOrderByEmailAndNumber("maria@example.com", "00000000")).toBeNull();
  });

  it("lista os pedidos do e-mail, mais recentes primeiro", async () => {
    const p = await createProduct({ stock: 5 });
    const a = await createOrder(orderInput({ customerEmail: "ana@example.com" }), [{ productId: p.id, quantity: 1 }]);
    const b = await createOrder(orderInput({ customerEmail: "ANA@example.com" }), [{ productId: p.id, quantity: 1 }]);
    await createOrder(orderInput({ customerEmail: "outra@example.com" }), [{ productId: p.id, quantity: 1 }]);
    await db.update(orders).set({ createdAt: new Date(Date.now() - 60_000) }).where(eq(orders.id, a.order.id));

    expect((await listOrdersByEmail("ana@example.com")).map((o) => o.id)).toEqual([b.order.id, a.order.id]);
  });
});
