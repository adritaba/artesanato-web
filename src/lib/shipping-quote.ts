import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { products } from "@/db/schema";
import { MelhorEnvioError, melhorEnvioConfigured, quoteMelhorEnvio, type PackageItem } from "@/lib/melhor-envio";
import { reportError } from "@/lib/monitoring";
import { tableShippingOption, type ShippingOption } from "@/lib/shipping";

export type ShippingQuote = {
  options: ShippingOption[];
  /** "table" quando o Melhor Envio está desligado, falhou ou não atende o CEP. */
  source: "melhor-envio" | "table";
};

export class ShippingUnavailableError extends Error {
  constructor(message = "A forma de entrega escolhida não está mais disponível. Escolha outra.") {
    super(message);
    this.name = "ShippingUnavailableError";
  }
}

type CartItem = { productId: number; quantity: number };

async function packageItems(items: CartItem[]): Promise<PackageItem[]> {
  if (items.length === 0) return [];
  const rows = await db
    .select({
      id: products.id,
      priceCents: products.priceCents,
      weightGrams: products.weightGrams,
      lengthCm: products.lengthCm,
      widthCm: products.widthCm,
      heightCm: products.heightCm,
    })
    .from(products)
    .where(inArray(products.id, items.map((i) => i.productId)));
  const byId = new Map(rows.map((r) => [r.id, r]));
  return items.flatMap((i) => {
    const p = byId.get(i.productId);
    return p ? [{ productId: p.id, quantity: i.quantity, unitPriceCents: p.priceCents, ...p }] : [];
  });
}

/**
 * Formas de entrega para o CEP e as peças. Usa o Melhor Envio quando configurado; se ele falhar
 * ou não atender o CEP, cai na tabela fixa por UF (e registra no monitoramento).
 * Lista vazia só se o CEP for inválido.
 */
export async function quoteShipping(
  cep: string,
  items: CartItem[],
  deps: { fetchImpl?: typeof fetch } = {},
): Promise<ShippingQuote> {
  const fallback = tableShippingOption(cep);
  const table = (): ShippingQuote => ({ options: fallback ? [fallback] : [], source: "table" });
  if (!fallback || !melhorEnvioConfigured()) return table();

  try {
    const options = await quoteMelhorEnvio(cep, await packageItems(items), deps.fetchImpl);
    if (options.length > 0) return { options, source: "melhor-envio" };
    await reportError(new MelhorEnvioError("Nenhum serviço disponível para o CEP."), {
      area: "shipping.melhor-envio",
      severity: "warning",
      extra: { cepPrefix: cep.replace(/\D/g, "").slice(0, 5) },
    });
  } catch (err) {
    await reportError(err, {
      area: "shipping.melhor-envio",
      severity: "warning",
      extra: { cepPrefix: cep.replace(/\D/g, "").slice(0, 5) },
    });
  }
  return table();
}

/**
 * Cota de novo no servidor e devolve a opção escolhida pelo cliente: o preço nunca vem do navegador.
 * Lança ShippingUnavailableError se a opção não existir mais (ex.: o Melhor Envio caiu e só
 * sobrou a tabela fixa, ou o serviço deixou de atender o CEP).
 */
export async function resolveShippingOption(
  cep: string,
  items: CartItem[],
  chosenId: string,
  deps: { fetchImpl?: typeof fetch } = {},
): Promise<ShippingOption> {
  const { options } = await quoteShipping(cep, items, deps);
  const chosen = options.find((o) => o.id === chosenId);
  if (!chosen) throw new ShippingUnavailableError();
  return chosen;
}
