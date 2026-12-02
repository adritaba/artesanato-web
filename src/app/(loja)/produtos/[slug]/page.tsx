import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { addToCart } from "@/app/(loja)/carrinho/actions";
import { ProductImage } from "@/components/product-image";
import { db } from "@/db";
import { products } from "@/db/schema";
import { formatBRL } from "@/lib/format";

type Props = { params: Promise<{ slug: string }> };

const getProduct = cache(async (slug: string) => {
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.active, true)));
  return product ?? null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return {};
  return {
    title: product.name,
    description: product.description.slice(0, 160),
    openGraph: product.imageUrl ? { images: [product.imageUrl] } : undefined,
  };
}

export default async function ProductPage({ params }: Props) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();

  const soldOut = product.stock === 0;

  return (
    <article className="grid gap-8 md:grid-cols-2">
      <ProductImage name={product.name} imageUrl={product.imageUrl} className="rounded-lg" />

      <div className="space-y-4">
        <h1 className="font-serif text-3xl">{product.name}</h1>
        <p className="text-2xl text-clay-700">{formatBRL(product.priceCents)}</p>
        <p className="whitespace-pre-line text-ink/80">{product.description}</p>
        <p className="text-sm text-ink/60">
          {soldOut
            ? "Esgotado"
            : product.stock === 1
              ? "Peça única"
              : `${product.stock} disponíveis`}
        </p>

        <form action={addToCart} className="flex items-center gap-3">
          <input type="hidden" name="productId" value={product.id} />
          {product.stock > 1 && (
            <input
              type="number"
              name="quantity"
              min={1}
              max={product.stock}
              defaultValue={1}
              aria-label="Quantidade"
              className="input w-20"
            />
          )}
          <button type="submit" className="btn" disabled={soldOut}>
            {soldOut ? "Esgotado" : "Adicionar ao carrinho"}
          </button>
        </form>
      </div>
    </article>
  );
}
