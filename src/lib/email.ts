import { env } from "@/lib/env";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Evita e-mail duplicado se a mesma mensagem for enviada de novo (Resend guarda por 24h). */
  idempotencyKey?: string;
};

/**
 * Envia um e-mail pela API do Resend.
 * - Sem RESEND_API_KEY: só registra no log (dev sem conta no Resend).
 * - Com EMAIL_OVERRIDE_TO: entrega tudo nesse endereço (o remetente de teste do Resend
 *   só envia para o e-mail da própria conta).
 * Lança erro se o Resend recusar; quem chama decide se isso pode derrubar a operação.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const { RESEND_API_KEY, EMAIL_FROM, EMAIL_OVERRIDE_TO } = env();
  const to = EMAIL_OVERRIDE_TO ?? message.to;
  const subject = EMAIL_OVERRIDE_TO ? `[para ${message.to}] ${message.subject}` : message.subject;

  if (!RESEND_API_KEY) {
    console.info(`[e-mail não enviado: sem RESEND_API_KEY] para=${to} assunto="${subject}"\n${message.text}`);
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey } : {}),
    },
    body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, html: message.html, text: message.text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Resend recusou o e-mail (HTTP ${res.status}): ${await res.text()}`);
  }
}
