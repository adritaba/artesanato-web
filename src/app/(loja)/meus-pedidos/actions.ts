"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { reportError } from "@/lib/monitoring";
import { findOrderByEmailAndNumber, sendOrderListEmail } from "@/lib/order-lookup";
import { clientIp, hitRateLimit } from "@/lib/rate-limit";

export type LookupState = { error?: string; message?: string };

const factor = () => (process.env.NODE_ENV === "production" ? 1 : 10);
const emailSchema = z.email().max(200);

/** E-mail + número → abre o pedido. Limitado por IP contra tentativa e erro de números. */
export async function findOrder(_prev: LookupState, formData: FormData): Promise<LookupState> {
  const email = String(formData.get("email") ?? "").trim();
  const number = String(formData.get("number") ?? "");
  if (!emailSchema.safeParse(email).success) return { error: "Informe o e-mail usado na compra." };
  if (!number.trim()) return { error: "Informe o número do pedido." };

  const limit = await hitRateLimit(`order-lookup:ip:${clientIp(await headers())}`, 10 * factor(), 10 * 60);
  if (!limit.allowed) return { error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." };

  const id = await findOrderByEmailAndNumber(email, number);
  if (!id) {
    return {
      error:
        "Não encontramos um pedido com esse e-mail e número. Confira os dados ou peça a lista de pedidos por e-mail abaixo.",
    };
  }
  redirect(`/pedido/${id}`);
}

/**
 * "Não sei o número": envia a lista de pedidos para o próprio e-mail. A resposta é sempre a mesma,
 * exista ou não pedido, para a página não revelar quem comprou na loja.
 */
export async function emailOrderList(_prev: LookupState, formData: FormData): Promise<LookupState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!emailSchema.safeParse(email).success) return { error: "Informe um e-mail válido." };

  const ip = await hitRateLimit(`order-list:ip:${clientIp(await headers())}`, 5 * factor(), 10 * 60);
  const perEmail = await hitRateLimit(`order-list:email:${email}`, 3 * factor(), 60 * 60);
  if (!ip.allowed || !perEmail.allowed) return { error: "Muitos pedidos de lista. Tente de novo mais tarde." };

  try {
    await sendOrderListEmail(email);
  } catch (err) {
    await reportError(err, { area: "email.order-list" });
    return { error: "Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos." };
  }
  return {
    message: `Se houver pedidos feitos com ${email} no último ano, a lista chega em instantes. Confira também o spam.`,
  };
}
