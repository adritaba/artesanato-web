import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { productImages } from "@/db/schema";

/**
 * Subconsulta com a URL da capa (foto de menor posição) do produto, para usar em selects
 * sobre `products`. Leituras ficam aqui, separadas de product-images.ts, para não carregar o sharp à toa.
 */
// Nomes qualificados à mão: dentro de um select sobre `products`, o Drizzle escreve
// ${products.id} como "id" sem tabela — e na subconsulta o Postgres o leria como product_images.id.
export const coverUrlSql = sql<string | null>`(
  select pi.url from product_images pi
  where pi.product_id = "products"."id"
  order by pi.position, pi.id limit 1
)`;

export type ProductImage = typeof productImages.$inferSelect;

/** Fotos de um produto, na ordem de exibição (a primeira é a capa). */
export async function listProductImages(productId: number): Promise<ProductImage[]> {
  return db
    .select()
    .from(productImages)
    .where(eq(productImages.productId, productId))
    .orderBy(asc(productImages.position), asc(productImages.id));
}
