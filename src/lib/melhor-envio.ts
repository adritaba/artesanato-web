import { z } from "zod";
import { env } from "@/lib/env";
import { normalizeCep, type ShippingOption } from "@/lib/shipping";

/**
 * Cotação de frete na API do Melhor Envio (POST /api/v2/me/shipment/calculate).
 * Doc: https://docs.melhorenvio.com.br/reference/calculo-de-fretes-por-produtos
 *
 * Cada peça vai como um produto (cm, kg, valor segurado); o Melhor Envio monta as caixas.
 * Lança MelhorEnvioError em qualquer falha: quem chama decide usar a tabela fixa.
 */

const BASE_URL = {
  sandbox: "https://sandbox.melhorenvio.com.br",
  production: "https://melhorenvio.com.br",
} as const;

const TIMEOUT_MS = 8000;

export class MelhorEnvioError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "MelhorEnvioError";
  }
}

/** Uma peça do carrinho com peso e caixa (de products). */
export type PackageItem = {
  productId: number;
  quantity: number;
  unitPriceCents: number;
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
};

// Resposta: uma lista de serviços. Os indisponíveis para o trecho vêm com "error" (ou sem preço).
const quoteSchema = z.array(
  z
    .object({
      id: z.number(),
      name: z.string(),
      price: z.union([z.string(), z.number()]).optional(),
      custom_price: z.union([z.string(), z.number()]).optional(),
      delivery_time: z.number().optional(),
      custom_delivery_time: z.number().optional(),
      company: z.object({ name: z.string() }).loose().optional(),
      error: z.string().optional(),
    })
    .loose(),
);

export function melhorEnvioConfigured(): boolean {
  const { MELHOR_ENVIO_TOKEN, MELHOR_ENVIO_FROM_ZIP } = env();
  return !!MELHOR_ENVIO_TOKEN && !!MELHOR_ENVIO_FROM_ZIP;
}

/** "Correios" + "PAC" → "Correios PAC"; evita repetir quando o nome já traz a empresa. */
function serviceName(company: string | undefined, name: string): string {
  if (!company || name.toLowerCase().startsWith(company.toLowerCase())) return name;
  return `${company} ${name}`;
}

/** Converte a resposta da API nas opções do checkout (só serviços com preço), da mais barata à mais cara. */
export function parseQuote(raw: unknown): ShippingOption[] {
  const parsed = quoteSchema.safeParse(raw);
  if (!parsed.success) throw new MelhorEnvioError("Resposta inesperada do Melhor Envio.");

  const options: ShippingOption[] = [];
  for (const s of parsed.data) {
    if (s.error) continue;
    // custom_*: valores com as regras da conta (descontos, prazo extra); a doc recomenda usá-los.
    const price = Number(s.custom_price ?? s.price);
    if (!Number.isFinite(price) || price <= 0) continue;
    options.push({
      id: `me-${s.id}`,
      serviceId: s.id,
      name: serviceName(s.company?.name, s.name),
      priceCents: Math.round(price * 100),
      deliveryDays: s.custom_delivery_time ?? s.delivery_time ?? null,
      estimated: false,
    });
  }
  return options.sort((a, b) => a.priceCents - b.priceCents);
}

/** Corpo da requisição de cotação (exportado para os testes). */
export function buildQuoteBody(fromZip: string, toZip: string, items: PackageItem[], services?: string) {
  return {
    from: { postal_code: fromZip },
    to: { postal_code: toZip },
    products: items.map((i) => ({
      id: String(i.productId),
      width: i.widthCm,
      height: i.heightCm,
      length: i.lengthCm,
      weight: i.weightGrams / 1000,
      // Peça artesanal: declara o valor para o seguro da transportadora.
      insurance_value: i.unitPriceCents / 100,
      quantity: i.quantity,
    })),
    options: { receipt: false, own_hand: false },
    ...(services ? { services } : {}),
  };
}

export async function quoteMelhorEnvio(
  toCep: string,
  items: PackageItem[],
  fetchImpl: typeof fetch = fetch,
): Promise<ShippingOption[]> {
  const { MELHOR_ENVIO_TOKEN, MELHOR_ENVIO_ENV, MELHOR_ENVIO_FROM_ZIP, MELHOR_ENVIO_USER_AGENT, MELHOR_ENVIO_SERVICES } =
    env();
  const from = normalizeCep(MELHOR_ENVIO_FROM_ZIP ?? "");
  const to = normalizeCep(toCep);
  if (!MELHOR_ENVIO_TOKEN || !from) throw new MelhorEnvioError("Melhor Envio não configurado.");
  if (!to) throw new MelhorEnvioError("CEP de destino inválido.");
  if (items.length === 0) return [];

  let res: Response;
  try {
    res = await fetchImpl(`${BASE_URL[MELHOR_ENVIO_ENV]}/api/v2/me/shipment/calculate`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${MELHOR_ENVIO_TOKEN}`,
        // A API exige nome da aplicação e e-mail de contato técnico.
        "User-Agent": MELHOR_ENVIO_USER_AGENT ?? "Atelie",
      },
      body: JSON.stringify(buildQuoteBody(from, to, items, MELHOR_ENVIO_SERVICES)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    throw new MelhorEnvioError(`Falha de rede ao cotar o frete: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new MelhorEnvioError(`Melhor Envio respondeu HTTP ${res.status}: ${detail}`, res.status);
  }
  return parseQuote(await res.json());
}
