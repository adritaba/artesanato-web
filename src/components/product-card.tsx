import Link from "next/link";
import type { Product } from "@/db/schema";
import { formatBRL } from "@/lib/format";
import { ProductImage } from "./product-image";

export function ProductCard({ product }: { product: Product }) {
  const soldOut = product.stock === 0;
  return (
    <Link
      href={`/produtos/${product.slug}`}
      className="group overflow-hidden rounded-lg border border-sand-200 bg-white transition hover:shadow-md"
    >
      <ProductImage
        name={product.name}
        imageUrl={product.imageUrl}
        className={soldOut ? "opacity-50" : ""}
      />
      <div className="space-y-1 p-4">
        <h2 className="font-medium group-hover:text-clay-700">{product.name}</h2>
        <p className="text-sm text-ink/80">
          {soldOut ? "Esgotado" : formatBRL(product.priceCents)}
        </p>
      </div>
    </Link>
  );
}
