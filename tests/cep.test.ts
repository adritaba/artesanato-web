import { describe, expect, it, vi } from "vitest";
import { formatCep, lookupCep } from "@/lib/cep";

const VIACEP_SE = {
  cep: "01001-000",
  logradouro: "Praça da Sé",
  complemento: "lado ímpar",
  bairro: "Sé",
  localidade: "São Paulo",
  uf: "SP",
};

const BRASILAPI_SE = { cep: "01001000", state: "SP", city: "São Paulo", neighborhood: "Sé", street: "Praça da Sé" };

/** fetch simulado: cada serviço responde com o que for passado (status + corpo) ou lança erro de rede. */
function fakeFetch(responses: { viacep?: [number, unknown] | "rede"; brasilapi?: [number, unknown] | "rede" }) {
  return vi.fn(async (url: string | URL | Request) => {
    const r = String(url).includes("viacep") ? responses.viacep : responses.brasilapi;
    if (!r || r === "rede") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify(r[1]), { status: r[0] });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("máscara do CEP", () => {
  it("formata enquanto digita e ao colar", () => {
    expect(formatCep("0")).toBe("0");
    expect(formatCep("01001")).toBe("01001");
    expect(formatCep("010010")).toBe("01001-0");
    expect(formatCep("01001000")).toBe("01001-000");
    expect(formatCep("01.001-000")).toBe("01001-000");
    expect(formatCep("01001-0009999")).toBe("01001-000");
    expect(formatCep("abc")).toBe("");
  });
});

describe("busca do CEP", () => {
  it("usa o ViaCEP e não copia o complemento dele (é a faixa do CEP)", async () => {
    const f = fakeFetch({ viacep: [200, VIACEP_SE] });
    expect(await lookupCep("01001-000", f)).toEqual({
      status: "found",
      address: { street: "Praça da Sé", district: "Sé", city: "São Paulo", state: "SP", source: "viacep" },
    });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toBe("https://viacep.com.br/ws/01001000/json/");
  });

  it("cai na BrasilAPI quando o ViaCEP está fora do ar", async () => {
    const f = fakeFetch({ viacep: "rede", brasilapi: [200, BRASILAPI_SE] });
    const r = await lookupCep("01001000", f);
    expect(r).toMatchObject({ status: "found", address: { city: "São Paulo", source: "brasilapi" } });
  });

  it("CEP inexistente no ViaCEP e na BrasilAPI → não encontrado", async () => {
    const f = fakeFetch({ viacep: [200, { erro: "true" }], brasilapi: [404, { message: "CEP não encontrado" }] });
    expect(await lookupCep("99999-999", f)).toEqual({ status: "not_found" });
  });

  it("os dois fora do ar → indisponível (o cliente preenche à mão)", async () => {
    expect(await lookupCep("01001000", fakeFetch({ viacep: [500, {}], brasilapi: "rede" }))).toEqual({
      status: "unavailable",
    });
    expect(await lookupCep("01001000", fakeFetch({ viacep: [200, "<html>"], brasilapi: [404, {}] }))).toEqual({
      status: "unavailable",
    });
  });

  it("aceita cidade de CEP único, sem rua nem bairro", async () => {
    const f = fakeFetch({ viacep: [200, { localidade: "Serra da Saudade", uf: "mg", logradouro: "", bairro: "" }] });
    expect(await lookupCep("35617000", f)).toMatchObject({
      status: "found",
      address: { street: "", district: "", city: "Serra da Saudade", state: "MG" },
    });
  });

  it("CEP incompleto não consulta nada", async () => {
    const f = fakeFetch({});
    expect(await lookupCep("0100", f)).toEqual({ status: "not_found" });
    expect(f).not.toHaveBeenCalled();
  });
});
