import { asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";

import { MIN_PASSWORD } from "@/lib/password-policy";

export { MIN_PASSWORD };

const passwordField = z
  .string()
  .min(MIN_PASSWORD, `A senha precisa ter ao menos ${MIN_PASSWORD} caracteres`)
  .max(128, "A senha pode ter no máximo 128 caracteres");

export const newAdminSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome"),
  email: z.email("E-mail inválido").transform((e) => e.toLowerCase()),
  password: passwordField,
});

/** Senha nova digitada duas vezes (troca, redefinição pelo admin e "esqueci minha senha"). */
export const newPasswordSchema = z
  .object({ password: passwordField, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "As senhas não conferem", path: ["confirm"] });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Informe a senha atual"),
    password: passwordField,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "As senhas não conferem", path: ["confirm"] })
  .refine((v) => v.password !== v.currentPassword, { message: "Escolha uma senha diferente da atual", path: ["password"] });

export type NewAdmin = z.infer<typeof newAdminSchema>;

export class AdminError extends Error {}

/**
 * Cria um administrador com e-mail e senha. Usado pelo painel e pelo script
 * `pnpm admin:create` (o cadastro público do Better Auth fica desligado).
 */
export async function createAdmin(input: NewAdmin) {
  const ctx = await auth().$context;
  if (await ctx.internalAdapter.findUserByEmail(input.email)) {
    throw new AdminError("Já existe um administrador com este e-mail.");
  }
  const created = await ctx.internalAdapter.createUser(
    { name: input.name, email: input.email, emailVerified: true },
    { method: "admin" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: created.id,
    providerId: "credential",
    accountId: created.id,
    password: await ctx.password.hash(input.password),
  });
  return created;
}

export async function listAdmins() {
  return db
    .select({ id: user.id, name: user.name, email: user.email, createdAt: user.createdAt })
    .from(user)
    .orderBy(asc(user.name));
}

/**
 * Um administrador define a senha de OUTRO (ex.: quem esqueceu e não tem e-mail configurado).
 * Encerra todas as sessões da conta. A própria senha se troca em "Minha conta", com a senha atual.
 */
export async function setAdminPassword(targetId: string, password: string, currentUserId: string): Promise<{ email: string }> {
  if (targetId === currentUserId) throw new AdminError("Para trocar a sua senha, use \"Minha conta\".");
  const ctx = await auth().$context;
  const target = await ctx.internalAdapter.findUserById(targetId);
  if (!target) throw new AdminError("Administrador não encontrado.");

  const hash = await ctx.password.hash(password);
  // Sessões primeiro: se a gravação da senha falhar, a conta fica com a senha antiga e sem sessões abertas.
  await ctx.internalAdapter.deleteUserSessions(targetId);
  if (await ctx.internalAdapter.findCredentialAccount(targetId)) {
    await ctx.internalAdapter.updatePassword(targetId, hash);
  } else {
    await ctx.internalAdapter.linkAccount({ userId: targetId, providerId: "credential", accountId: targetId, password: hash });
  }
  return { email: target.email };
}

/** Remove um administrador (e suas sessões). Não permite remover a si mesmo nem o último. */
export async function deleteAdmin(id: string, currentUserId: string) {
  if (id === currentUserId) throw new AdminError("Você não pode remover a própria conta.");
  const [{ total }] = await db.select({ total: count() }).from(user);
  if (total <= 1) throw new AdminError("É preciso manter ao menos um administrador.");
  await db.delete(user).where(eq(user.id, id)); // sessões e contas caem em cascata
}
