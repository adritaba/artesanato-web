/**
 * Verifica que a baixa de estoque impede vender a mesma peça única duas vezes:
 * dispara dois pedidos simultâneos para um produto com estoque 1.
 * Uso: pnpm test:stock
 */
import { eq, inArray } from "drizzle-orm";
import { db, pool } from "../src/db";
import { orders, products } from "../src/db/schema";
import { createOrder, OutOfStockError } from "../src/lib/orders";

const customer = {
  customerName: "Teste Concorrência",
  customerEmail: "teste@example.com",
  customerPhone: "11999999999",
  shipping: {
    zip: "01001-000",
    street: "Praça da Sé",
    number: "1",
    district: "Sé",
    city: "São Paulo",
    state: "SP",
  },
  shippingOption: { id: "tabela", serviceId: null, name: "Entrega padrão", priceCents: 2500, deliveryDays: null, estimated: true },
};

async function main() {
  const [product] = await db
    .insert(products)
    .values({
      slug: `teste-estoque-${Date.now()}`,
      name: "Peça de teste",
      priceCents: 1000,
      stock: 1,
    })
    .returning();

  const results = await Promise.allSettled([
    createOrder(customer, [{ productId: product.id, quantity: 1 }]),
    createOrder(customer, [{ productId: product.id, quantity: 1 }]),
  ]);

  const ok = results.filter((r) => r.status === "fulfilled");
  const outOfStock = results.filter(
    (r) => r.status === "rejected" && r.reason instanceof OutOfStockError,
  );
  const [after] = await db.select().from(products).where(eq(products.id, product.id));

  // limpeza
  const orderIds = ok.map((r) => (r as PromiseFulfilledResult<Awaited<ReturnType<typeof createOrder>>>).value.order.id);
  if (orderIds.length) await db.delete(orders).where(inArray(orders.id, orderIds));
  await db.delete(products).where(eq(products.id, product.id));

  const passed = ok.length === 1 && outOfStock.length === 1 && after.stock === 0;
  console.log(
    `${passed ? "PASSOU" : "FALHOU"}: ${ok.length} pedido(s) aceito(s), ${outOfStock.length} recusado(s) por estoque, estoque final ${after.stock}.`,
  );
  if (!passed) {
    for (const r of results) if (r.status === "rejected") console.error(r.reason);
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
