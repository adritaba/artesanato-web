"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { z } from "zod";
import { changePasswordSchema } from "@/lib/admins";
import { auth, requireAdmin } from "@/lib/auth";
import { hitRateLimit } from "@/lib/rate-limit";

export type ChangePasswordState = {
  error?: string;
  fieldErrors?: Partial<Record<"currentPassword" | "password" | "confirm", string[]>>;
  saved?: boolean;
  at?: number;
};

/** Troca a senha do administrador logado. Exige a senha atual e encerra as outras sessões dele. */
export async function changeOwnPassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const { user } = await requireAdmin();

  const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Revise os campos destacados.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  // Limita tentativas de adivinhar a senha atual com uma sessão roubada.
  const limit = await hitRateLimit(`change-password:${user.id}`, 5, 15 * 60);
  if (!limit.allowed) return { error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." };

  try {
    // O plugin nextCookies grava o cookie da sessão nova (as outras são encerradas).
    await auth().api.changePassword({
      body: { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.password, revokeOtherSessions: true },
      headers: await headers(),
    });
  } catch (err) {
    if (isAPIError(err) && err.body?.code === "INVALID_PASSWORD") {
      return { fieldErrors: { currentPassword: ["Senha atual incorreta."] } };
    }
    if (isAPIError(err)) return { error: "Não foi possível trocar a senha. Tente de novo." };
    throw err;
  }
  return { saved: true, at: Date.now() };
}
