"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AdminError, createAdmin, deleteAdmin, newAdminSchema, newPasswordSchema, setAdminPassword } from "@/lib/admins";
import { requireAdmin } from "@/lib/auth";

export type NewAdminState = {
  error?: string;
  fieldErrors?: Partial<Record<"name" | "email" | "password", string[]>>;
  created?: string;
};

export async function addAdmin(_prev: NewAdminState, formData: FormData): Promise<NewAdminState> {
  const { user } = await requireAdmin();
  const parsed = newAdminSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Revise os campos destacados.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  try {
    await createAdmin(parsed.data);
  } catch (err) {
    if (err instanceof AdminError) return { error: err.message };
    throw err;
  }
  console.info(`Administrador ${parsed.data.email} criado por ${user.email}`);
  revalidatePath("/admin/administradores");
  return { created: parsed.data.email };
}

export type RemoveAdminState = { error?: string };

export async function removeAdmin(_prev: RemoveAdminState, formData: FormData): Promise<RemoveAdminState> {
  const { user } = await requireAdmin();
  const id = String(formData.get("userId") ?? "");
  try {
    await deleteAdmin(id, user.id);
  } catch (err) {
    if (err instanceof AdminError) return { error: err.message };
    throw err;
  }
  console.info(`Administrador ${id} removido por ${user.email}`);
  revalidatePath("/admin/administradores");
  return {};
}

export type SetPasswordState = {
  error?: string;
  fieldErrors?: Partial<Record<"password" | "confirm", string[]>>;
  savedFor?: string;
  at?: number;
};

/** Define uma senha nova para OUTRO administrador e encerra as sessões dele. */
export async function setPasswordForAdmin(_prev: SetPasswordState, formData: FormData): Promise<SetPasswordState> {
  const { user } = await requireAdmin();
  const parsed = newPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Revise os campos destacados.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const id = String(formData.get("userId") ?? "");
  try {
    const { email } = await setAdminPassword(id, parsed.data.password, user.id);
    console.info(`Senha de ${email} redefinida por ${user.email}`);
    return { savedFor: email, at: Date.now() };
  } catch (err) {
    if (err instanceof AdminError) return { error: err.message };
    throw err;
  }
}
