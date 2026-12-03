import { vi } from "vitest";
import { db } from "@/db";
import { products, type Product } from "@/db/schema";
import { resetEnvCache } from "@/lib/env";
import type { NewOrderInput } from "@/lib/orders";
import type { ShippingOption } from "@/lib/shipping";

let seq = 0;

export async function createProduct(overrides: Partial<typeof products.$inferInsert> = {}): Promise<Product> {
  seq += 1;
  const [p] = await db
    .insert(products)
    .values({ slug: `peca-${seq}`, name: `Peça ${seq}`, priceCents: 10000, stock: 1, ...overrides })
    .returning();
  return p;
}

export const TABLE_OPTION: ShippingOption = {
  id: "tabela",
  serviceId: null,
  name: "Entrega padrão",
  priceCents: 2500,
  deliveryDays: null,
  estimated: true,
};

export function orderInput(overrides: Partial<NewOrderInput> = {}): NewOrderInput {
  return {
    customerName: "Maria Teste",
    customerEmail: "maria@example.com",
    customerPhone: "11999999999",
    shipping: {
      zip: "01001-000",
      street: "Praça da Sé",
      number: "1",
      district: "Sé",
      city: "São Paulo",
      state: "SP",
    },
    shippingOption: TABLE_OPTION,
    ...overrides,
  };
}

/** Troca variáveis de ambiente e força o env() a relê-las. */
export function setEnv(vars: Record<string, string>) {
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
  resetEnvCache();
}

/** Linhas JSON do monitoramento escritas no console.error durante o teste. */
export function monitorLines(spy: { mock: { calls: unknown[][] } }): Record<string, unknown>[] {
  return spy.mock.calls
    .map((c) => c[0])
    .filter((l): l is string => typeof l === "string" && l.includes('"monitor":true'))
    .map((l) => JSON.parse(l));
}
