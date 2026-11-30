// Frete simples por região. Integração com Melhor Envio/Correios fica para depois.
// Este módulo é puro (sem acesso a servidor) e pode ser usado no cliente.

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

/** Retorna o frete em centavos, ou null se a UF for inválida. */
export function shippingCostCents(uf: string): number | null {
  const region = REGION_BY_UF[uf.toUpperCase()];
  return region ? PRICE_BY_REGION_CENTS[region] : null;
}
