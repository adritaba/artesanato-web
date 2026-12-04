import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { orderItems, orders, products, productViews } from "@/db/schema";
import { applyPaymentStatus, createOrder } from "@/lib/orders";
import {
  conversionRate,
  getProductStats,
  isBotUserAgent,
  listRelatedProducts,
  listStorefrontProducts,
  parseStatsPeriod,
  parseStorefrontSort,
  recordProductView,
  sortStatsRows,
} from "@/lib/stats";
import { createProduct, orderInput } from "./helpers";

// O banco em memória é um só por arquivo: cada teste começa sem produtos, pedidos e visualizações.
beforeEach(async () => {
  await db.delete(productViews);
  await db.delete(orderItems);
  await db.delete(orders);
  await db.delete(products);
});

/** Cria um pedido pago com os itens dados. */
async function paidOrder(items: { productId: number; quantity: number }[], createdAt?: Date) {
  const { order } = await createOrder(orderInput(), items);
  await applyPaymentStatus({
    orderId: order.id,
    paymentId: `pg-${order.id}`,
    status: "approved",
    amountCents: order.totalCents,
  });
  if (createdAt) await db.update(orders).set({ createdAt }).where(sql`${orders.id} = ${order.id}`);
  return order;
}

/** Grava visualizações num dia relativo a hoje (0 = hoje, 10 = há 10 dias). */
async function viewsDaysAgo(productId: number, daysAgo: number, views: number) {
  await db.insert(productViews).values({
    productId,
    day: sql`((now() at time zone 'UTC') - interval '3 hours')::date - ${daysAgo}::int` as unknown as string,
    views,
  });
}

describe("visualizações", () => {
  it("soma uma por chamada no dia e ignora produto inativo ou inexistente", async () => {
    const p = await createProduct();
    const inactive = await createProduct({ active: false });

    expect(await recordProductView(p.id)).toBe(true);
    expect(await recordProductView(p.id)).toBe(true);
    expect(await recordProductView(inactive.id)).toBe(false);
    expect(await recordProductView(999_999)).toBe(false);

    const rows = await db.select().from(productViews);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ productId: p.id, views: 2 });
  });

  it("reconhece robôs pelo User-Agent", () => {
    expect(isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBotUserAgent("facebookexternalhit/1.1")).toBe(true);
    expect(isBotUserAgent(null)).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36")).toBe(false);
  });
});

describe("estatísticas do painel", () => {
  it("conta vendas só de pedidos pagos e respeita o período", async () => {
    const a = await createProduct({ name: "A", stock: 10, priceCents: 5000 });
    const b = await createProduct({ name: "B", stock: 10, priceCents: 3000 });

    await paidOrder([{ productId: a.id, quantity: 2 }, { productId: b.id, quantity: 1 }]);
    await paidOrder([{ productId: a.id, quantity: 1 }], new Date(Date.now() - 40 * 24 * 3600 * 1000));
    await createOrder(orderInput(), [{ productId: b.id, quantity: 3 }]); // pendente: não conta

    await viewsDaysAgo(a.id, 0, 10);
    await viewsDaysAgo(a.id, 40, 5);
    await viewsDaysAgo(b.id, 3, 4);

    const month = await getProductStats(30);
    const rowA = month.rows.find((r) => r.id === a.id)!;
    const rowB = month.rows.find((r) => r.id === b.id)!;
    expect(rowA).toMatchObject({ views: 10, unitsSold: 2, orders: 1, revenueCents: 10000 });
    expect(rowB).toMatchObject({ views: 4, unitsSold: 1, orders: 1, revenueCents: 3000 });
    expect(month.totals).toEqual({ views: 14, unitsSold: 3, orders: 1, revenueCents: 13000 });

    const all = await getProductStats(null);
    expect(all.rows.find((r) => r.id === a.id)).toMatchObject({ views: 15, unitsSold: 3, orders: 2 });
    expect(all.totals.orders).toBe(2);
  });

  it("ordena e calcula a conversão", () => {
    const base = { slug: "x", active: true, stock: 1, coverUrl: null, orders: 0 };
    const rows = [
      { ...base, id: 1, name: "Bolsa", views: 5, unitsSold: 3, revenueCents: 300 },
      { ...base, id: 2, name: "Anel", views: 9, unitsSold: 1, revenueCents: 900 },
    ];
    expect(sortStatsRows(rows, "vistos").map((r) => r.id)).toEqual([2, 1]);
    expect(sortStatsRows(rows, "vendidos").map((r) => r.id)).toEqual([1, 2]);
    expect(sortStatsRows(rows, "faturamento").map((r) => r.id)).toEqual([2, 1]);
    expect(conversionRate(1, 4)).toBe(25);
    expect(conversionRate(1, 0)).toBeNull();
    expect(parseStatsPeriod("xyz")).toBe("30d");
    expect(parseStatsPeriod("tudo")).toBe("tudo");
  });
});

describe("ordenação da vitrine", () => {
  it("ordena por nome, mais vistos e mais vendidos, com esgotados no fim", async () => {
    const vaso = await createProduct({ name: "Vaso", stock: 5 });
    const colar = await createProduct({ name: "Colar", stock: 5 });
    const bolsa = await createProduct({ name: "Bolsa", stock: 5 });
    const esgotado = await createProduct({ name: "Anel", stock: 0 });
    await createProduct({ name: "Inativo", active: false });

    await viewsDaysAgo(colar.id, 1, 50);
    await viewsDaysAgo(vaso.id, 2, 20);
    await viewsDaysAgo(esgotado.id, 0, 999);
    await viewsDaysAgo(bolsa.id, 200, 500); // fora da janela da vitrine
    await paidOrder([{ productId: vaso.id, quantity: 3 }]);
    await paidOrder([{ productId: bolsa.id, quantity: 1 }]);

    const names = async (sort: string) =>
      (await listStorefrontProducts(parseStorefrontSort(sort))).map((p) => p.name);

    expect(await names("nome")).toEqual(["Anel", "Bolsa", "Colar", "Vaso"]);
    expect(await names("qualquer-coisa")).toEqual(["Anel", "Bolsa", "Colar", "Vaso"]);
    expect(await names("mais-vistos")).toEqual(["Colar", "Vaso", "Bolsa", "Anel"]);
    expect(await names("mais-vendidos")).toEqual(["Vaso", "Bolsa", "Colar", "Anel"]);
  });
});

describe("você também pode gostar", () => {
  it("lista outras peças à venda e com estoque, as mais vistas primeiro", async () => {
    const atual = await createProduct({ name: "Atual", stock: 2 });
    const vista = await createProduct({ name: "Vista", stock: 1 });
    const outra = await createProduct({ name: "Outra", stock: 1 });
    const esgotada = await createProduct({ name: "Esgotada", stock: 0 });
    const inativa = await createProduct({ name: "Inativa", active: false });
    await viewsDaysAgo(vista.id, 1, 30);
    await viewsDaysAgo(esgotada.id, 1, 99);
    await viewsDaysAgo(inativa.id, 1, 99);

    expect((await listRelatedProducts(atual.id)).map((p) => p.name)).toEqual(["Vista", "Outra"]);
    expect((await listRelatedProducts(atual.id, 1)).map((p) => p.id)).toEqual([vista.id]);
    expect((await listRelatedProducts(vista.id)).map((p) => p.id)).toEqual([atual.id, outra.id]);
  });
});
