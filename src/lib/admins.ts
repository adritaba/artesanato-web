import { asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";

export const newAdminSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome"),
  email: z.email("E-mail inválido").transform((e) => e.toLowerCase()),
  password: z.string().min(10, "A senha precisa ter ao menos 10 caracteres"),
});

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

/** Remove um administrador (e suas sessões). Não permite remover a si mesmo nem o último. */
export async function deleteAdmin(id: string, currentUserId: string) {
  if (id === currentUserId) throw new AdminError("Você não pode remover a própria conta.");
  const [{ total }] = await db.select({ total: count() }).from(user);
  if (total <= 1) throw new AdminError("É preciso manter ao menos um administrador.");
  await db.delete(user).where(eq(user.id, id)); // sessões e contas caem em cascata
}
