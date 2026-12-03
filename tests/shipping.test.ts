import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkoutSchema } from "@/app/(loja)/checkout/schema";
import { buildQuoteBody, MelhorEnvioError, parseQuote, quoteMelhorEnvio } from "@/lib/melhor-envio";
import {
  describeOption,
  normalizeCep,
  orderShippingLabel,
  tableShippingOption,
  ufFromCep,
} from "@/lib/shipping";
import { quoteShipping, resolveShippingOption, ShippingUnavailableError } from "@/lib/shipping-quote";
import { createProduct, monitorLines, setEnv } from "./helpers";

const ME_ENV = {
  MELHOR_ENVIO_TOKEN: "token-de-teste",
  MELHOR_ENVIO_FROM_ZIP: "01310-100",
  MELHOR_ENVIO_ENV: "sandbox",
  MELHOR_ENVIO_USER_AGENT: "Atelie (dev@example.com)",
};

// Resposta no formato da API (preços em string; serviço indisponível com "error").
const API_RESPONSE = [
  { id: 1, name: "PAC", price: "25.50", custom_price: "24.90", delivery_time: 7, custom_delivery_time: 8, company: { id: 1, name: "Correios" } },
  { id: 2, name: "SEDEX", price: "41.20", custom_price: "41.20", delivery_time: 2, custom_delivery_time: 3, company: { id: 1, name: "Correios" } },
  { id: 3, name: ".Package", error: "Transportadora não atende este trecho.", company: { id: 2, name: "Jadlog" } },
  { id: 17, name: "Mini Envios", price: "16.30", delivery_time: 10, company: { id: 1, name: "Correios" } },
];

function fakeFetch(response: unknown, status = 200) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(response), { status }));
}

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  errorSpy.mockRestore();
  vi.unstubAllEnvs();
  setEnv({});
});

describe("CEP e tabela fixa", () => {
  it("normaliza o CEP", () => {
    expect(normalizeCep("01310-100")).toBe("01310100");
    expect(normalizeCep(" 01310100 ")).toBe("01310100");
    expect(normalizeCep("1310-100")).toBeNull();
  });

  it("descobre a UF pelas faixas dos Correios", () => {
    expect(ufFromCep("01310-100")).toBe("SP");
    expect(ufFromCep("20040-020")).toBe("RJ");
    expect(ufFromCep("70040-010")).toBe("DF");
    expect(ufFromCep("73010-000")).toBe("DF");
    expect(ufFromCep("74000-000")).toBe("GO");
    expect(ufFromCep("69301-000")).toBe("RR");
    expect(ufFromCep("69900-000")).toBe("AC");
    expect(ufFromCep("90010-000")).toBe("RS");
    expect(ufFromCep("00999-000")).toBeNull();
  });

  it("monta a opção da tabela pela região do CEP", () => {
    expect(tableShippingOption("01310-100")).toMatchObject({ id: "tabela", priceCents: 2500, estimated: true });
    expect(tableShippingOption("66000-000")?.priceCents).toBe(4900); // PA, norte
    expect(tableShippingOption("123")).toBeNull();
  });

  it("descreve prazo e rótulo do pedido", () => {
    expect(describeOption({ name: "Correios PAC", deliveryDays: 1 })).toBe("Correios PAC · até 1 dia útil");
    expect(describeOption({ name: "Correios PAC", deliveryDays: 7 })).toBe("Correios PAC · até 7 dias úteis");
    expect(orderShippingLabel({ shippingService: null, shippingDeliveryDays: null, shippingState: "SP" })).toBe("Frete (SP)");
    expect(orderShippingLabel({ shippingService: "Correios SEDEX", shippingDeliveryDays: 3, shippingState: "SP" })).toBe(
      "Frete: Correios SEDEX · até 3 dias úteis",
    );
  });
});

describe("checkoutSchema", () => {
  const base = {
    name: "Maria Teste",
    email: "maria@example.com",
    phone: "11999999999",
    zip: "01310-100",
    street: "Av. Paulista",
    number: "1000",
    district: "Bela Vista",
    city: "São Paulo",
    state: "SP",
    shippingOption: "me-1",
    consent: "on",
  };

  it("aceita dados válidos", () => {
    expect(checkoutSchema.safeParse(base).success).toBe(true);
  });

  it("exige UF compatível com o CEP e uma forma de entrega", () => {
    const wrongUf = checkoutSchema.safeParse({ ...base, state: "RJ" });
    expect(wrongUf.success).toBe(false);
    expect(wrongUf.error?.issues[0].message).toMatch(/UF não corresponde/);
    expect(checkoutSchema.safeParse({ ...base, shippingOption: "" }).success).toBe(false);
  });
});

describe("Melhor Envio: API", () => {
  it("monta o corpo em cm, kg e reais", () => {
    const body = buildQuoteBody(
      "01310100",
      "20040020",
      [{ productId: 7, quantity: 2, unitPriceCents: 8990, weightGrams: 450, lengthCm: 30, widthCm: 20, heightCm: 12 }],
      "1,2",
    );
    expect(body).toEqual({
      from: { postal_code: "01310100" },
      to: { postal_code: "20040020" },
      products: [{ id: "7", width: 20, height: 12, length: 30, weight: 0.45, insurance_value: 89.9, quantity: 2 }],
      options: { receipt: false, own_hand: false },
      services: "1,2",
    });
  });

  it("usa custom_price/custom_delivery_time, ignora indisponíveis e ordena pelo preço", () => {
    expect(parseQuote(API_RESPONSE)).toEqual([
      { id: "me-17", serviceId: 17, name: "Correios Mini Envios", priceCents: 1630, deliveryDays: 10, estimated: false },
      { id: "me-1", serviceId: 1, name: "Correios PAC", priceCents: 2490, deliveryDays: 8, estimated: false },
      { id: "me-2", serviceId: 2, name: "Correios SEDEX", priceCents: 4120, deliveryDays: 3, estimated: false },
    ]);
  });

  it("recusa resposta em formato inesperado", () => {
    expect(() => parseQuote({ message: "Unauthenticated." })).toThrow(MelhorEnvioError);
  });

  it("chama a URL do sandbox com token e User-Agent", async () => {
    setEnv(ME_ENV);
    const fetchImpl = fakeFetch(API_RESPONSE);
    const items = [{ productId: 1, quantity: 1, unitPriceCents: 5000, weightGrams: 300, lengthCm: 20, widthCm: 15, heightCm: 10 }];
    const options = await quoteMelhorEnvio("20040-020", items, fetchImpl as unknown as typeof fetch);

    expect(options).toHaveLength(3);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer token-de-teste", "User-Agent": "Atelie (dev@example.com)" });
    expect(JSON.parse(String(init?.body))).toMatchObject({ from: { postal_code: "01310100" }, to: { postal_code: "20040020" } });
  });

  it("transforma HTTP de erro e falha de rede em MelhorEnvioError", async () => {
    setEnv(ME_ENV);
    const items = [{ productId: 1, quantity: 1, unitPriceCents: 5000, weightGrams: 300, lengthCm: 20, widthCm: 15, heightCm: 10 }];
    await expect(quoteMelhorEnvio("20040-020", items, fakeFetch({ message: "x" }, 401) as never)).rejects.toThrow(/HTTP 401/);
    const offline = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(quoteMelhorEnvio("20040-020", items, offline as never)).rejects.toThrow(/Falha de rede/);
  });
});

describe("quoteShipping / resolveShippingOption", () => {
  it("sem token, usa a tabela fixa", async () => {
    const p = await createProduct();
    const quote = await quoteShipping("20040-020", [{ productId: p.id, quantity: 1 }]);
    expect(quote).toEqual({ source: "table", options: [expect.objectContaining({ id: "tabela", priceCents: 2500 })] });
  });

  it("com token, cota com peso e medidas do produto", async () => {
    setEnv(ME_ENV);
    const p = await createProduct({ priceCents: 12000, weightGrams: 800, lengthCm: 40, widthCm: 30, heightCm: 25 });
    const fetchImpl = fakeFetch(API_RESPONSE);
    const quote = await quoteShipping("20040-020", [{ productId: p.id, quantity: 1 }], { fetchImpl: fetchImpl as never });

    expect(quote.source).toBe("melhor-envio");
    expect(quote.options.map((o) => o.id)).toEqual(["me-17", "me-1", "me-2"]);
    const sent = JSON.parse(String(fetchImpl.mock.calls[0][1]?.body));
    expect(sent.products[0]).toMatchObject({ weight: 0.8, length: 40, width: 30, height: 25, insurance_value: 120 });
  });

  it("se o Melhor Envio falhar, cai na tabela e registra um aviso", async () => {
    setEnv(ME_ENV);
    const p = await createProduct();
    const quote = await quoteShipping("20040-020", [{ productId: p.id, quantity: 1 }], {
      fetchImpl: fakeFetch({ message: "erro" }, 500) as never,
    });
    expect(quote.source).toBe("table");
    expect(quote.options[0].priceCents).toBe(2500);
    const [line] = monitorLines(errorSpy);
    expect(line).toMatchObject({ area: "shipping.melhor-envio", severity: "warning", extra: { cepPrefix: "20040" } });
  });

  it("se nenhum serviço atende o CEP, também usa a tabela", async () => {
    setEnv(ME_ENV);
    const p = await createProduct();
    const onlyErrors = [{ id: 1, name: "PAC", error: "Fora da área" }];
    const quote = await quoteShipping("20040-020", [{ productId: p.id, quantity: 1 }], { fetchImpl: fakeFetch(onlyErrors) as never });
    expect(quote.source).toBe("table");
  });

  it("CEP inválido não tem opções", async () => {
    expect((await quoteShipping("000", [])).options).toEqual([]);
  });

  it("resolve a opção escolhida com o preço cotado no servidor", async () => {
    setEnv(ME_ENV);
    const p = await createProduct();
    const items = [{ productId: p.id, quantity: 1 }];
    const option = await resolveShippingOption("20040-020", items, "me-2", { fetchImpl: fakeFetch(API_RESPONSE) as never });
    expect(option).toMatchObject({ id: "me-2", priceCents: 4120, name: "Correios SEDEX" });
  });

  it("opção que sumiu (ex.: Melhor Envio caiu entre a cotação e o pedido) → ShippingUnavailableError", async () => {
    setEnv(ME_ENV);
    const p = await createProduct();
    const items = [{ productId: p.id, quantity: 1 }];
    await expect(
      resolveShippingOption("20040-020", items, "me-2", { fetchImpl: fakeFetch({}, 503) as never }),
    ).rejects.toThrow(ShippingUnavailableError);
  });
});
