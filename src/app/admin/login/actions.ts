"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export type LoginState = { error?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Informe e-mail e senha." };

  try {
    // O plugin nextCookies grava o cookie de sessão na resposta desta action.
    await auth().api.signInEmail({ body: { email, password }, headers: await headers() });
  } catch (err) {
    if (isAPIError(err)) {
      return {
        error:
          err.status === "TOO_MANY_REQUESTS"
            ? "Muitas tentativas. Aguarde um minuto e tente de novo."
            : "E-mail ou senha inválidos.",
      };
    }
    throw err;
  }
  redirect("/admin"); // fora do try: redirect() funciona lançando uma exceção
}
