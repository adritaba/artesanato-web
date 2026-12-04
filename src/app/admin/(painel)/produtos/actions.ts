"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import {
  addProductImages,
  deleteProductImage,
  ImageUploadError,
  moveProductImage,
} from "@/lib/product-images";
import { createProduct, productFormSchema, SlugTakenError, updateProduct, type ProductFormFields } from "@/lib/products";
import { StorageNotConfiguredError } from "@/lib/storage";
import { notifyBackInStock } from "@/lib/stock-alerts";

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
  // Se a peça voltou ao estoque, avisa quem pediu (depois da resposta, sem segurar o painel).
  after(() => notifyBackInStock(savedId));
  if (!id) redirect(`/admin/produtos/${savedId}?criado=1`);
  return { saved: true };
}

// ---------------------------------------------------------------------------
// Fotos
// ---------------------------------------------------------------------------

function readIds(formData: FormData) {
  const productId = Number(formData.get("productId"));
  const imageId = Number(formData.get("imageId"));
  return {
    productId: Number.isInteger(productId) && productId > 0 ? productId : null,
    imageId: Number.isInteger(imageId) && imageId > 0 ? imageId : null,
  };
}

export type UploadImagesState = { error?: string; added?: number; at?: number };

export async function uploadImages(_prev: UploadImagesState, formData: FormData): Promise<UploadImagesState> {
  await requireAdmin();
  const { productId } = readIds(formData);
  if (!productId) return { error: "Produto inválido." };

  const files = formData.getAll("images").filter((f): f is File => f instanceof File);
  try {
    const added = await addProductImages(productId, files);
    revalidatePath("/", "layout");
    return { added, at: Date.now() };
  } catch (err) {
    if (err instanceof ImageUploadError || err instanceof StorageNotConfiguredError) return { error: err.message };
    throw err;
  }
}

export async function moveImage(formData: FormData): Promise<void> {
  await requireAdmin();
  const { productId, imageId } = readIds(formData);
  const to = formData.get("to");
  if (!productId || !imageId || (to !== "first" && to !== "up" && to !== "down")) return;
  await moveProductImage(productId, imageId, to);
  revalidatePath("/", "layout");
}

export async function removeImage(formData: FormData): Promise<void> {
  await requireAdmin();
  const { productId, imageId } = readIds(formData);
  if (!productId || !imageId) return;
  await deleteProductImage(productId, imageId);
  revalidatePath("/", "layout");
}
