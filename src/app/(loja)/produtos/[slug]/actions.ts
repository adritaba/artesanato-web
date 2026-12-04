"use server";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import type { ShippingQuoteResult } from "@/app/(loja)/checkout/actions";
import { db } from "@/db";
import { products } from "@/db/schema";
import { clientIp, hitRateLimit } from "@/lib/rate-limit";
import { normalizeCep } from "@/lib/shipping";
import { quoteShipping } from "@/lib/shipping-quote";
import { stockAlertSchema, subscribeStockAlert } from "@/lib/stock-alerts";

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

export type StockAlertState = { ok?: boolean; message?: string; error?: string; fieldError?: string };

/** "Avise-me quando chegar" (peça esgotada). Limitado por IP: o formulário é público. */
export async function requestStockAlert(_prev: StockAlertState, formData: FormData): Promise<StockAlertState> {
  const parsed = stockAlertSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return issue?.path[0] === "consent" ? { error: issue.message } : { fieldError: issue?.message ?? "Dados inválidos." };
  }

  const factor = process.env.NODE_ENV === "production" ? 1 : 10;
  const limit = await hitRateLimit(`stock-alert:ip:${clientIp(await headers())}`, 10 * factor, 60 * 60);
  if (!limit.allowed) return { error: "Muitos pedidos de aviso. Tente de novo mais tarde." };

  const result = await subscribeStockAlert(parsed.data.productId, parsed.data.email);
  switch (result) {
    case "subscribed":
    case "already":
      return { ok: true, message: `Combinado! Avisamos em ${parsed.data.email} quando a peça voltar.` };
    case "in_stock":
      return { error: "Boa notícia: a peça já está disponível de novo. Atualize a página." };
    default:
      return { error: "Peça não encontrada." };
  }
}
