"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AdminError, createAdmin, deleteAdmin, newAdminSchema } from "@/lib/admins";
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
