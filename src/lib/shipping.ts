// Frete: tipos comuns, tabela fixa por região (reserva quando o Melhor Envio está desligado ou
// fora do ar) e UF a partir do CEP. Este módulo é puro (sem acesso a servidor) e roda no cliente.

type Region = "sudeste" | "sul" | "centro-oeste" | "nordeste" | "norte";

const REGION_BY_UF: Record<string, Region> = {
  SP: "sudeste", RJ: "sudeste", MG: "sudeste", ES: "sudeste",
  PR: "sul", SC: "sul", RS: "sul",
  DF: "centro-oeste", GO: "centro-oeste", MT: "centro-oeste", MS: "centro-oeste",
  BA: "nordeste", SE: "nordeste", AL: "nordeste", PE: "nordeste", PB: "nordeste",
  RN: "nordeste", CE: "nordeste", PI: "nordeste", MA: "nordeste",
  PA: "norte", AM: "norte", AP: "norte", RR: "norte", RO: "norte", AC: "norte", TO: "norte",
};

const PRICE_BY_REGION_CENTS: Record<Region, number> = {
  sudeste: 2500,
  sul: 2900,
  "centro-oeste": 3500,
  nordeste: 3900,
  norte: 4900,
};

export const UFS = Object.keys(REGION_BY_UF).sort();

/** Retorna o frete da tabela fixa em centavos, ou null se a UF for inválida. */
export function shippingCostCents(uf: string): number | null {
  const region = REGION_BY_UF[uf.toUpperCase()];
  return region ? PRICE_BY_REGION_CENTS[region] : null;
}

// Faixas de CEP por UF (Correios), pelos 5 primeiros dígitos.
const CEP_RANGES: [from: number, to: number, uf: string][] = [
  [1000, 19999, "SP"], [20000, 28999, "RJ"], [29000, 29999, "ES"], [30000, 39999, "MG"],
  [40000, 48999, "BA"], [49000, 49999, "SE"], [50000, 56999, "PE"], [57000, 57999, "AL"],
  [58000, 58999, "PB"], [59000, 59999, "RN"], [60000, 63999, "CE"], [64000, 64999, "PI"],
  [65000, 65999, "MA"], [66000, 68899, "PA"], [68900, 68999, "AP"], [69000, 69299, "AM"],
  [69300, 69399, "RR"], [69400, 69899, "AM"], [69900, 69999, "AC"], [70000, 72799, "DF"],
  [72800, 72999, "GO"], [73000, 73699, "DF"], [73700, 76799, "GO"], [76800, 76999, "RO"],
  [77000, 77999, "TO"], [78000, 78899, "MT"], [79000, 79999, "MS"], [80000, 87999, "PR"],
  [88000, 89999, "SC"], [90000, 99999, "RS"],
];

/** "01310-100" → "01310100". null se não tiver 8 dígitos. */
export function normalizeCep(cep: string): string | null {
  const digits = cep.replace(/\D/g, "");
  return digits.length === 8 ? digits : null;
}

/** UF do CEP pelas faixas dos Correios. null se o CEP for inválido ou fora das faixas. */
export function ufFromCep(cep: string): string | null {
  const digits = normalizeCep(cep);
  if (!digits) return null;
  const prefix = Number(digits.slice(0, 5));
  return CEP_RANGES.find(([from, to]) => prefix >= from && prefix <= to)?.[2] ?? null;
}

/** Uma forma de entrega oferecida no checkout. */
export type ShippingOption = {
  /** Identificador estável enviado pelo formulário: "me-1" (Melhor Envio, serviço 1) ou "tabela". */
  id: string;
  /** Id do serviço no Melhor Envio; null na tabela fixa. */
  serviceId: number | null;
  /** Nome exibido, ex.: "Correios PAC". */
  name: string;
  priceCents: number;
  /** Prazo em dias úteis; null quando desconhecido (tabela fixa). */
  deliveryDays: number | null;
  /** true = valor da tabela fixa, não cotado na transportadora. */
  estimated: boolean;
};

export const TABLE_OPTION_ID = "tabela";

/** Opção da tabela fixa para o CEP (reserva). null se o CEP for inválido. */
export function tableShippingOption(cep: string): ShippingOption | null {
  const uf = ufFromCep(cep);
  const cents = uf ? shippingCostCents(uf) : null;
  if (cents === null) return null;
  return { id: TABLE_OPTION_ID, serviceId: null, name: "Entrega padrão", priceCents: cents, deliveryDays: null, estimated: true };
}

/** "Correios PAC · até 7 dias úteis" */
export function describeOption(option: Pick<ShippingOption, "name" | "deliveryDays">): string {
  if (option.deliveryDays == null) return option.name;
  const days = option.deliveryDays === 1 ? "1 dia útil" : `${option.deliveryDays} dias úteis`;
  return `${option.name} · até ${days}`;
}

/** Rótulo do frete de um pedido: "Frete: Correios PAC · até 7 dias úteis", ou "Frete (SP)" nos antigos. */
export function orderShippingLabel(order: {
  shippingService: string | null;
  shippingDeliveryDays: number | null;
  shippingState: string;
}): string {
  if (!order.shippingService) return `Frete (${order.shippingState})`;
  return `Frete: ${describeOption({ name: order.shippingService, deliveryDays: order.shippingDeliveryDays })}`;
}
