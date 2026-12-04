/**
 * Máscara e consulta de CEP para o checkout. Roda no navegador: o ViaCEP e a BrasilAPI
 * são gratuitas e liberam CORS, então a consulta não passa pelo nosso servidor.
 */

/** Aplica a máscara 00000-000 enquanto o cliente digita ou cola (aceita "01.001-000", "01001000"...). */
export function formatCep(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

export type CepAddress = {
  street: string;
  district: string;
  city: string;
  state: string;
  source: "viacep" | "brasilapi";
};

export type CepLookup =
  | { status: "found"; address: CepAddress }
  /** Nenhum serviço conhece o CEP. */
  | { status: "not_found" }
  /** Os serviços falharam (fora do ar, lentos ou sem internet): o cliente preenche à mão. */
  | { status: "unavailable" };

type Attempt = { kind: "found"; address: CepAddress } | { kind: "not_found" } | { kind: "error" };

const TIMEOUT_MS = 5000;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Resposta do ViaCEP (https://viacep.com.br/ws/{cep}/json/). CEP inexistente vem com `erro`. */
export function parseViaCep(data: unknown): Attempt {
  if (!data || typeof data !== "object") return { kind: "error" };
  const d = data as Record<string, unknown>;
  if (d.erro === true || d.erro === "true") return { kind: "not_found" };
  const city = text(d.localidade);
  const state = text(d.uf).toUpperCase();
  if (!city || state.length !== 2) return { kind: "error" };
  // "complemento" do ViaCEP é a faixa do CEP ("lado ímpar"), não o complemento do cliente: não usar.
  return {
    kind: "found",
    address: { street: text(d.logradouro), district: text(d.bairro), city, state, source: "viacep" },
  };
}

/** Resposta da BrasilAPI (https://brasilapi.com.br/api/cep/v1/{cep}). */
export function parseBrasilApi(data: unknown): Attempt {
  if (!data || typeof data !== "object") return { kind: "error" };
  const d = data as Record<string, unknown>;
  const city = text(d.city);
  const state = text(d.state).toUpperCase();
  if (!city || state.length !== 2) return { kind: "error" };
  return {
    kind: "found",
    address: { street: text(d.street), district: text(d.neighborhood), city, state, source: "brasilapi" },
  };
}

async function getJson(url: string, fetchImpl: typeof fetch, timeoutMs: number): Promise<{ status: number; body: unknown }> {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: "application/json" } });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function tryViaCep(cep: string, fetchImpl: typeof fetch, timeoutMs: number): Promise<Attempt> {
  try {
    const { status, body } = await getJson(`https://viacep.com.br/ws/${cep}/json/`, fetchImpl, timeoutMs);
    if (status === 400) return { kind: "not_found" }; // formato inválido
    if (status !== 200) return { kind: "error" };
    return parseViaCep(body);
  } catch {
    return { kind: "error" };
  }
}

async function tryBrasilApi(cep: string, fetchImpl: typeof fetch, timeoutMs: number): Promise<Attempt> {
  try {
    const { status, body } = await getJson(`https://brasilapi.com.br/api/cep/v1/${cep}`, fetchImpl, timeoutMs);
    // A BrasilAPI responde 404 tanto para CEP inexistente quanto quando os serviços dela falham;
    // sem como distinguir, vale como erro (e o ViaCEP decide se o CEP existe).
    if (status !== 200) return { kind: "error" };
    return parseBrasilApi(body);
  } catch {
    return { kind: "error" };
  }
}

/**
 * Busca o endereço de um CEP: ViaCEP primeiro e, se ele não achar ou falhar, a BrasilAPI.
 * Nunca lança: em qualquer falha, devolve "unavailable" e o cliente preenche à mão.
 */
export async function lookupCep(
  cep: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = TIMEOUT_MS,
): Promise<CepLookup> {
  const digits = cep.replace(/\D/g, "");
  if (digits.length !== 8) return { status: "not_found" };

  const viaCep = await tryViaCep(digits, fetchImpl, timeoutMs);
  if (viaCep.kind === "found") return { status: "found", address: viaCep.address };

  const brasilApi = await tryBrasilApi(digits, fetchImpl, timeoutMs);
  if (brasilApi.kind === "found") return { status: "found", address: brasilApi.address };

  return viaCep.kind === "not_found" ? { status: "not_found" } : { status: "unavailable" };
}
