import { env } from "@/lib/env";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Evita e-mail duplicado se a mesma mensagem for enviada de novo (Resend guarda por 24h). */
  idempotencyKey?: string;
};

/** Esperas antes de cada nova tentativa quando a conexão com o Resend cai. */
const RETRY_DELAYS_MS = [300, 1_000];
/** Prazo total, somando todas as tentativas: quem chama pode estar com o usuário esperando. */
const TIMEOUT_MS = 10_000;

/**
 * fetch com novas tentativas só para falha de conexão (o fetch lança TypeError).
 * Resposta HTTP, mesmo de erro, e prazo esgotado (TimeoutError) não são repetidos.
 */
async function fetchWithRetry(url: string, init: RequestInit): Promise<Response> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(url, { ...init, signal });
    } catch (err) {
      if (!(err instanceof TypeError) || attempt >= RETRY_DELAYS_MS.length) throw err;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
    }
  }
}

/**
 * Envia um e-mail pela API do Resend.
 * - Sem RESEND_API_KEY: só registra no log (dev sem conta no Resend).
 * - Com EMAIL_OVERRIDE_TO: entrega tudo nesse endereço (o remetente de teste do Resend
 *   só envia para o e-mail da própria conta).
 * - Se a conexão cair, tenta de novo até 2 vezes, com a mesma chave de idempotência
 *   (a queda pode ocorrer depois de o Resend já ter aceitado a mensagem).
 * Lança erro se o Resend recusar ou não responder; quem chama decide se isso pode derrubar a operação.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const { RESEND_API_KEY, EMAIL_FROM, EMAIL_OVERRIDE_TO } = env();
  const to = EMAIL_OVERRIDE_TO ?? message.to;
  const subject = EMAIL_OVERRIDE_TO ? `[para ${message.to}] ${message.subject}` : message.subject;

  if (!RESEND_API_KEY) {
    console.info(`[e-mail não enviado: sem RESEND_API_KEY] para=${to} assunto="${subject}"\n${message.text}`);
    return;
  }

  const res = await fetchWithRetry("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": message.idempotencyKey ?? crypto.randomUUID(),
    },
    body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, html: message.html, text: message.text }),
  });
  if (!res.ok) {
    throw new Error(`Resend recusou o e-mail (HTTP ${res.status}): ${await res.text()}`);
  }
}
