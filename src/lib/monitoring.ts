import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { hitRateLimit } from "@/lib/rate-limit";

/**
 * Monitoramento de erros sem serviço externo.
 *
 * - Todo erro vira UMA linha JSON no log (stderr), com `"monitor":true`, fácil de filtrar
 *   nos logs do Fly.io: `fly logs | grep '"monitor":true'`.
 * - Erros críticos (checkout, pagamento, webhook) também mandam e-mail para ALERT_EMAIL,
 *   no máximo um por tipo (`area`) a cada 15 minutos, para uma falha repetida não lotar a caixa.
 *
 * Nunca lança: reportar um erro não pode derrubar a operação que já falhou.
 */

export type Severity = "warning" | "error" | "critical";

export type ErrorReport = {
  /** De onde veio, em pontos: "checkout", "webhook.mercadopago", "shipping.melhor-envio"... */
  area: string;
  severity?: Severity;
  /** Dados úteis para investigar (ids, status). Não coloque dados pessoais do cliente. */
  extra?: Record<string, unknown>;
};

const ALERT_WINDOW_SECONDS = 15 * 60;

function describe(error: unknown): { name: string; message: string; stack?: string; digest?: string } {
  if (error instanceof Error) {
    const digest = "digest" in error && typeof error.digest === "string" ? error.digest : undefined;
    return { name: error.name, message: error.message, stack: error.stack, digest };
  }
  return { name: "NonError", message: typeof error === "string" ? error : JSON.stringify(error) };
}

/** A linha de log estruturada (exportada para os testes). */
export function formatReport(error: unknown, report: ErrorReport, now = new Date()): string {
  const { name, message, stack, digest } = describe(error);
  return JSON.stringify({
    monitor: true,
    time: now.toISOString(),
    severity: report.severity ?? "error",
    area: report.area,
    name,
    message,
    ...(digest && { digest }),
    ...(report.extra && { extra: report.extra }),
    ...(stack && { stack: stack.split("\n").slice(0, 12).join("\n") }),
  });
}

async function sendAlert(error: unknown, report: ErrorReport): Promise<void> {
  const to = env().ALERT_EMAIL;
  if (!to) return;
  // Um e-mail por área a cada 15 min; o contador também diz quantas vezes ocorreu na janela.
  const limit = await hitRateLimit(`alert:${report.area}`, 1, ALERT_WINDOW_SECONDS);
  if (!limit.allowed) return;

  const { name, message, stack } = describe(error);
  const extra = report.extra ? JSON.stringify(report.extra, null, 2) : "";
  const text = [
    `Erro crítico em "${report.area}".`,
    "",
    `${name}: ${message}`,
    extra && `\nDetalhes:\n${extra}`,
    stack && `\n${stack}`,
    "",
    "Novos alertas desta área ficam suspensos por 15 minutos (os erros continuam no log).",
  ]
    .filter(Boolean)
    .join("\n");
  const escape = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

  await sendEmail({
    to,
    subject: `[Ateliê] Erro crítico: ${report.area}`,
    text,
    html: `<pre style="font-family:monospace;white-space:pre-wrap">${escape(text)}</pre>`,
  });
}

/** Registra um erro (sempre) e alerta por e-mail se for crítico. Nunca lança. */
export async function reportError(error: unknown, report: ErrorReport): Promise<void> {
  try {
    console.error(formatReport(error, report));
  } catch {
    console.error("[monitor] falha ao formatar o erro", report.area, error);
  }
  if (report.severity !== "critical") return;
  try {
    await sendAlert(error, report);
  } catch (alertErr) {
    console.error(formatReport(alertErr, { area: "monitoring.alert", severity: "error" }));
  }
}

/** Situação que exige atenção humana, mas não é exceção (ex.: pagamento após cancelamento). */
export function reportIncident(message: string, report: ErrorReport): Promise<void> {
  const err = new Error(message);
  err.name = "Incident";
  return reportError(err, report);
}
