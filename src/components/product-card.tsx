import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { ProductWithCover } from "@/lib/products";
import { formatBRL } from "@/lib/format";
import { ProductImage } from "./product-image";

export function ProductCard({ product, priority = false }: { product: ProductWithCover; priority?: boolean }) {
  const soldOut = product.stock === 0;

  return (
    <Link href={`/produtos/${product.slug}`} className="group">
      <Card className="h-full gap-0 overflow-hidden py-0 transition group-hover:shadow-md">
        <ProductImage
          name={product.name}
          src={product.coverUrl}
          priority={priority}
          className={soldOut ? "opacity-50" : undefined}
        />
        <CardContent className="space-y-1 p-4">
          <h2 className="font-medium group-hover:text-clay-700">{product.name}</h2>
          {soldOut ? (
            <Badge variant="secondary">Esgotado</Badge>
          ) : (
            <p className="text-sm text-muted-foreground">{formatBRL(product.priceCents)}</p>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
