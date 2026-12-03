import { X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MascotMessage } from "@/components/mascot";
import { ProductImage } from "@/components/product-image";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getCartDetails } from "@/lib/cart";
import { formatBRL } from "@/lib/format";
import { removeFromCart, updateCartItem } from "./actions";

export const metadata: Metadata = { title: "Carrinho" };

export default async function CartPage() {
  const { lines, subtotalCents } = await getCartDetails();
  const hasAvailable = lines.some((l) => l.quantity > 0);

  if (lines.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="font-serif text-3xl">Carrinho</h1>
        <MascotMessage mood="sad">
          <p>Seu carrinho está vazio.</p>
          <p className="text-muted-foreground">Que tal dar uma olhada nas peças? Cada uma é única!</p>
        </MascotMessage>
        <Button asChild size="lg">
          <Link href="/">Ver peças</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Carrinho</h1>

      <Card className="py-0">
        <CardContent className="px-0">
          <ul className="divide-y">
            {lines.map((line) => (
              <li key={line.productId} className="flex flex-wrap items-center gap-4 p-4">
                <div className="w-20 shrink-0 overflow-hidden rounded-md">
                  <ProductImage name={line.name} src={line.imageUrl} sizes="80px" />
                </div>
                <div className="min-w-40 flex-1">
                  <Link href={`/produtos/${line.slug}`} className="font-medium hover:underline">
                    {line.name}
                  </Link>
                  <p className="text-sm text-muted-foreground">{formatBRL(line.unitPriceCents)}</p>
                  {line.stock === 0 ? (
                    <p className="text-sm text-destructive">Esgotado — remova para continuar.</p>
                  ) : line.quantity < line.requestedQuantity ? (
                    <p className="text-sm text-amber-700">Só há {line.stock} disponível(is).</p>
                  ) : null}
                </div>
                {line.stock > 1 && (
                  <form action={updateCartItem} className="flex items-center gap-2">
                    <input type="hidden" name="productId" value={line.productId} />
                    <Input
                      type="number"
                      name="quantity"
                      min={0}
                      max={line.stock}
                      defaultValue={line.quantity}
                      aria-label={`Quantidade de ${line.name}`}
                      className="w-16"
                    />
                    <Button type="submit" variant="outline" size="sm">
                      Atualizar
                    </Button>
                  </form>
                )}
                <p className="w-24 text-right font-medium">{formatBRL(line.lineTotalCents)}</p>
                <form action={removeFromCart}>
                  <input type="hidden" name="productId" value={line.productId} />
                  <Button type="submit" variant="ghost" size="icon" aria-label={`Remover ${line.name}`}>
                    <X />
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-6">
        <p>
          Subtotal: <strong>{formatBRL(subtotalCents)}</strong>{" "}
          <span className="text-sm text-muted-foreground">(frete calculado no checkout)</span>
        </p>
        {hasAvailable ? (
          <Button asChild size="lg">
            <Link href="/checkout">Finalizar compra</Link>
          </Button>
        ) : (
          <Button size="lg" disabled>
            Finalizar compra
          </Button>
        )}
      </div>
    </div>
  );
}
