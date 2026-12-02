"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createProduct, productFormSchema, SlugTakenError, updateProduct, type ProductFormFields } from "@/lib/products";

export type ProductFormState = {
  error?: string;
  fieldErrors?: Partial<Record<ProductFormFields, string[]>>;
  saved?: boolean;
};

/** Cria (sem productId) ou atualiza (com productId) um produto. */
export async function saveProduct(_prev: ProductFormState, formData: FormData): Promise<ProductFormState> {
  await requireAdmin();

  const parsed = productFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Revise os campos destacados.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const rawId = formData.get("productId");
  const id = rawId ? Number(rawId) : null;
  if (rawId && !Number.isInteger(id)) return { error: "Produto inválido." };

  let savedId: number;
  try {
    if (id) {
      const updated = await updateProduct(id, parsed.data);
      if (!updated) return { error: "Produto não encontrado." };
      savedId = updated.id;
    } else {
      savedId = (await createProduct(parsed.data)).id;
    }
  } catch (err) {
    if (err instanceof SlugTakenError) return { fieldErrors: { slug: [err.message] } };
    throw err;
  }

  // Vitrine, página do produto e listas do painel mostram o dado novo.
  revalidatePath("/", "layout");
  if (!id) redirect(`/admin/produtos/${savedId}?criado=1`);
  return { saved: true };
}
