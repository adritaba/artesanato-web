import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn<typeof fetch>();
const message = { to: "maria@example.com", subject: "Oi", html: "<p>Oi</p>", text: "Oi" };

const ok = () => new Response("{}", { status: 200 });
const connectionError = () => new TypeError("fetch failed");
const keys = () => fetchMock.mock.calls.map(([, init]) => new Headers(init?.headers).get("Idempotency-Key"));

let sendEmail: typeof import("@/lib/email").sendEmail;

beforeEach(async () => {
  // env() guarda o resultado: recarrega os módulos já com a chave fictícia.
  vi.resetModules();
  vi.stubEnv("RESEND_API_KEY", "re_ficticia");
  vi.stubGlobal("fetch", fetchMock);
  ({ sendEmail } = await import("@/lib/email"));
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fetchMock.mockReset();
});

describe("sendEmail: novas tentativas", () => {
  it("tenta de novo quando a conexão cai, com a mesma chave de idempotência", async () => {
    fetchMock.mockRejectedValueOnce(connectionError()).mockRejectedValueOnce(connectionError()).mockResolvedValueOnce(ok());
    const sending = sendEmail(message);
    await vi.runAllTimersAsync();
    await sending;
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(keys()[0]).toBeTruthy();
    expect(new Set(keys()).size).toBe(1);
  });

  it("desiste e lança o erro depois de 3 tentativas", async () => {
    fetchMock.mockRejectedValue(connectionError());
    const failed = expect(sendEmail(message)).rejects.toThrow("fetch failed");
    await vi.runAllTimersAsync();
    await failed;
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("não repete quando o Resend recusa nem quando o prazo se esgota", async () => {
    fetchMock.mockResolvedValueOnce(new Response("inválido", { status: 422 }));
    await expect(sendEmail(message)).rejects.toThrow("HTTP 422");
    fetchMock.mockRejectedValueOnce(new DOMException("prazo", "TimeoutError"));
    await expect(sendEmail(message)).rejects.toThrow("prazo");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("usa a chave de quem chamou e gera uma diferente para cada mensagem sem chave", async () => {
    fetchMock.mockImplementation(async () => ok());
    await sendEmail({ ...message, idempotencyKey: "pedido-1-paid" });
    await sendEmail(message);
    await sendEmail(message);
    expect(keys()[0]).toBe("pedido-1-paid");
    expect(keys()[1]).not.toBe(keys()[2]);
  });
});
