"use server";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import type { ShippingQuoteResult } from "@/app/(loja)/checkout/actions";
import { db } from "@/db";
import { products } from "@/db/schema";
import { clientIp, hitRateLimit } from "@/lib/rate-limit";
import { normalizeCep } from "@/lib/shipping";
import { quoteShipping } from "@/lib/shipping-quote";

/**
 * Estimativa de frete na página do produto: uma unidade da peça até o CEP.
 * Divide o limite por IP com a cotação do checkout (cada chamada consulta o Melhor Envio).
 */
export async function estimateProductShipping(productId: number, cep: string): Promise<ShippingQuoteResult> {
  const zip = normalizeCep(cep);
  if (!zip) return { options: [], error: "CEP inválido." };
  if (!Number.isInteger(productId) || productId <= 0) return { options: [], error: "Peça não encontrada." };

  const factor = process.env.NODE_ENV === "production" ? 1 : 10;
  const limit = await hitRateLimit(`shipping-quote:ip:${clientIp(await headers())}`, 30 * factor, 10 * 60);
  if (!limit.allowed) return { options: [], error: "Muitas consultas de frete. Aguarde alguns minutos." };

  const [product] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.active, true)));
  if (!product) return { options: [], error: "Peça não encontrada." };

  const quote = await quoteShipping(zip, [{ productId, quantity: 1 }]);
  if (quote.options.length === 0) return { options: [], error: "Não entregamos neste CEP. Confira o número." };
  return { options: quote.options, estimated: quote.source === "table" };
}
