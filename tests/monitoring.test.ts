import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as clientErrors } from "@/app/api/client-errors/route";
import type { EmailMessage } from "@/lib/email";
import { formatReport, reportError, reportIncident } from "@/lib/monitoring";
import { monitorLines, setEnv } from "./helpers";

const sent: EmailMessage[] = [];
let failEmail = false;
vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(async (m: EmailMessage) => {
    if (failEmail) throw new Error("Resend fora do ar");
    sent.push(m);
  }),
}));

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  sent.length = 0;
  failEmail = false;
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  errorSpy.mockRestore();
  vi.unstubAllEnvs();
  setEnv({});
});

describe("formatReport", () => {
  it("gera uma linha JSON filtrável, com área, gravidade, extra e digest", () => {
    const err = Object.assign(new Error("falhou"), { digest: "abc123" });
    const line = JSON.parse(formatReport(err, { area: "checkout", severity: "critical", extra: { orderId: "x" } }, new Date(0)));
    expect(line).toMatchObject({
      monitor: true,
      time: "1970-01-01T00:00:00.000Z",
      severity: "critical",
      area: "checkout",
      name: "Error",
      message: "falhou",
      digest: "abc123",
      extra: { orderId: "x" },
    });
    expect(line.stack).toContain("falhou");
  });

  it("aceita valores que não são Error", () => {
    expect(JSON.parse(formatReport("texto", { area: "x" }))).toMatchObject({ name: "NonError", message: "texto", severity: "error" });
  });
});

describe("reportError", () => {
  it("sem ALERT_EMAIL, só registra no log", async () => {
    await reportError(new Error("x"), { area: "checkout", severity: "critical" });
    expect(monitorLines(errorSpy)).toHaveLength(1);
    expect(sent).toHaveLength(0);
  });

  it("crítico manda um e-mail por área a cada 15 minutos", async () => {
    setEnv({ ALERT_EMAIL: "alertas@example.com" });
    await reportError(new Error("um"), { area: "webhook.mercadopago", severity: "critical", extra: { paymentId: "1" } });
    await reportError(new Error("dois"), { area: "webhook.mercadopago", severity: "critical" });
    await reportError(new Error("outra área"), { area: "checkout", severity: "critical" });
    await reportError(new Error("não crítico"), { area: "client" });

    expect(sent.map((m) => m.subject)).toEqual(["[Ateliê] Erro crítico: webhook.mercadopago", "[Ateliê] Erro crítico: checkout"]);
    expect(sent[0].to).toBe("alertas@example.com");
    expect(sent[0].text).toContain('"paymentId": "1"');
    expect(monitorLines(errorSpy)).toHaveLength(4); // todos continuam no log
  });

  it("nunca lança, mesmo se o envio do alerta falhar", async () => {
    setEnv({ ALERT_EMAIL: "alertas@example.com" });
    failEmail = true;
    await expect(reportIncident("pagamento divergente", { area: "payment.incident", severity: "critical" })).resolves.toBeUndefined();
    const areas = monitorLines(errorSpy).map((l) => l.area);
    expect(areas).toEqual(["payment.incident", "monitoring.alert"]);
  });
});

describe("POST /api/client-errors", () => {
  const post = (body: string, ip = "10.0.0.1") =>
    clientErrors(
      new NextRequest("http://localhost/api/client-errors", {
        method: "POST",
        body,
        headers: { "content-type": "application/json", "x-real-ip": ip },
      }),
    );

  it("registra o erro do navegador sem a query string", async () => {
    const res = await post(JSON.stringify({ name: "TypeError", message: "x is undefined", path: "/carrinho?cupom=1" }));
    expect(res.status).toBe(204);
    const [line] = monitorLines(errorSpy);
    expect(line).toMatchObject({ area: "client", name: "TypeError", message: "x is undefined", extra: { path: "/carrinho" } });
  });

  it("recusa corpo inválido ou grande demais", async () => {
    expect((await post("não é json")).status).toBe(400);
    expect((await post(JSON.stringify({ message: "x" }))).status).toBe(400); // sem path
    expect((await post("x".repeat(9000))).status).toBe(413);
  });

  it("limita por IP", async () => {
    const body = JSON.stringify({ message: "x", path: "/" });
    const statuses = [];
    for (let i = 0; i < 21; i++) statuses.push((await post(body, "10.9.9.9")).status);
    expect(statuses.slice(0, 20).every((s) => s === 204)).toBe(true);
    expect(statuses[20]).toBe(429);
  });
});
