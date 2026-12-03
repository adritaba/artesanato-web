import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { account, session, user, verification } from "@/db/schema";
import { MIN_PASSWORD } from "@/lib/password-policy";
import { buildPasswordResetEmail } from "@/lib/password-reset-email";
import { sendEmail } from "@/lib/email";
import { appUrl, env } from "@/lib/env";

const RESET_TOKEN_SECONDS = 60 * 60;

function createAuth() {
  const { APP_URL, BETTER_AUTH_SECRET } = env();
  return betterAuth({
    secret: BETTER_AUTH_SECRET,
    baseURL: APP_URL,
    // Em dev, APP_URL pode ser o túnel https; o navegador local continua aceito.
    trustedOrigins:
      process.env.NODE_ENV === "production" ? [APP_URL] : [APP_URL, "http://localhost:3000"],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification },
    }),
    emailAndPassword: {
      enabled: true,
      // Só administradores entram; novas contas são criadas no painel ou pelo script.
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD,
      // "Esqueci minha senha": link por e-mail para /admin/redefinir-senha, válido por 1 hora.
      resetPasswordTokenExpiresIn: RESET_TOKEN_SECONDS,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        const url = appUrl(`/admin/redefinir-senha?token=${encodeURIComponent(token)}`);
        const email = buildPasswordResetEmail(user.name, url, RESET_TOKEN_SECONDS / 60);
        await sendEmail({ to: user.email, ...email });
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 7 }, // 7 dias
    plugins: [nextCookies()], // grava o cookie de sessão a partir de Server Actions
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

/**
 * Instância do Better Auth, criada na primeira chamada.
 * É preguiçosa como env(): o `next build` (ex.: no Docker) roda sem segredos.
 */
export function auth() {
  instance ??= createAuth();
  return instance;
}

export async function getAdminSession() {
  // headers() ANTES de auth(): marca a página como dinâmica no `next build`.
  // Na ordem inversa, o build (sem segredos, ex.: no Docker) tenta pré-gerar /admin e env() falha.
  const requestHeaders = await headers();
  return auth().api.getSession({ headers: requestHeaders });
}

/**
 * Exige um administrador logado; senão, manda para o login.
 * Chamar em TODA página e Server Action do painel: o layout sozinho não protege as actions.
 */
export async function requireAdmin() {
  const current = await getAdminSession();
  if (!current) redirect("/admin/login");
  return current;
}
