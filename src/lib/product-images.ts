import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { productImages } from "@/db/schema";
import { ImageUploadError, processUploadedImage } from "@/lib/image-processing";
import { listProductImages } from "@/lib/product-cover";
import { getStorage } from "@/lib/storage";
import { reportError } from "@/lib/monitoring";

export { ImageUploadError };

export const MAX_IMAGES_PER_PRODUCT = 12;
const MAX_SIDE = 1600;

/** Foto de produto: no máximo 1600 px no maior lado, sem cortar. */
function processImage(file: File): Promise<Uint8Array> {
  return processUploadedImage(file, { fit: "inside", maxSide: MAX_SIDE });
}

/** Acrescenta fotos ao fim da galeria. Valida e processa todas antes de gravar qualquer uma. */
export async function addProductImages(productId: number, files: File[]): Promise<number> {
  const valid = files.filter((f) => f.size > 0);
  if (valid.length === 0) throw new ImageUploadError("Escolha ao menos uma foto.");

  const existing = await listProductImages(productId);
  if (existing.length + valid.length > MAX_IMAGES_PER_PRODUCT) {
    throw new ImageUploadError(`Cada produto pode ter até ${MAX_IMAGES_PER_PRODUCT} fotos.`);
  }

  const processed = await Promise.all(valid.map(processImage));
  const storage = getStorage();
  let position = existing.length;

  for (const data of processed) {
    const key = `products/${productId}/${randomUUID()}.webp`;
    const { url } = await storage.put(key, data, "image/webp");
    await db.insert(productImages).values({ productId, url, storageKey: key, position: position++ });
  }
  return processed.length;
}

/** Regrava as posições como 0, 1, 2... na ordem dada. */
async function writeOrder(productId: number, orderedIds: number[]) {
  await db.transaction(async (tx) => {
    for (const [i, id] of orderedIds.entries()) {
      await tx
        .update(productImages)
        .set({ position: i })
        .where(and(eq(productImages.id, id), eq(productImages.productId, productId)));
    }
  });
}

export async function moveProductImage(productId: number, imageId: number, to: "first" | "up" | "down") {
  const ids = (await listProductImages(productId)).map((i) => i.id);
  const from = ids.indexOf(imageId);
  if (from < 0) return;
  ids.splice(from, 1);
  const target = to === "first" ? 0 : to === "up" ? Math.max(0, from - 1) : Math.min(ids.length, from + 1);
  ids.splice(target, 0, imageId);
  await writeOrder(productId, ids);
}

export async function deleteProductImage(productId: number, imageId: number) {
  const [img] = await db
    .delete(productImages)
    .where(and(eq(productImages.id, imageId), eq(productImages.productId, productId)))
    .returning();
  if (!img) return;
  if (img.storageKey) {
    try {
      await getStorage().delete(img.storageKey);
    } catch (err) {
      await reportError(err, { area: "storage.delete", severity: "warning", extra: { key: img.storageKey } });
    }
  }
  await writeOrder(productId, (await listProductImages(productId)).map((i) => i.id));
}
