"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { newPasswordSchema } from "@/lib/admins";
import { auth } from "@/lib/auth";
import { reportError } from "@/lib/monitoring";
import { clientIp, hitRateLimit } from "@/lib/rate-limit";

export type ForgotState = { error?: string; sent?: boolean };

/**
 * Envia o link de redefinição. A resposta é sempre igual, exista ou não o e-mail,
 * para a página não revelar quem é administrador.
 */
export async function requestPasswordReset(_prev: ForgotState, formData: FormData): Promise<ForgotState> {
  const parsed = z.email().safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { error: "Informe um e-mail válido." };
  const email = parsed.data;

  const ip = clientIp(await headers());
  for (const [key, limit] of [
    [`forgot-password:ip:${ip}`, 5],
    [`forgot-password:email:${email}`, 3],
  ] as const) {
    const r = await hitRateLimit(key, limit, 60 * 60);
    if (!r.allowed) return { error: "Muitos pedidos de redefinição. Aguarde e tente de novo mais tarde." };
  }

  try {
    await auth().api.requestPasswordReset({ body: { email } });
  } catch (err) {
    // Falha no envio do e-mail: registra, mas a resposta continua genérica.
    await reportError(err, { area: "auth.forgot-password" });
  }
  return { sent: true };
}

export type ResetState = { error?: string; fieldErrors?: Partial<Record<"password" | "confirm", string[]>> };

/** Grava a senha nova a partir do link do e-mail. O link vale uma vez e encerra as sessões da conta. */
export async function resetPassword(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const token = String(formData.get("token") ?? "");
  if (!token) return { error: "Link inválido. Peça um novo." };
  const parsed = newPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Revise os campos destacados.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  try {
    await auth().api.resetPassword({ body: { newPassword: parsed.data.password, token } });
  } catch (err) {
    if (isAPIError(err)) {
      return {
        error:
          err.body?.code === "INVALID_TOKEN"
            ? "Este link expirou ou já foi usado. Peça um novo."
            : "Não foi possível redefinir a senha. Tente de novo.",
      };
    }
    throw err;
  }
  redirect("/admin/login?senha=redefinida");
}
