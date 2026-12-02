import type { Metadata } from "next";
import Link from "next/link";
import { ProductImage } from "@/components/product-image";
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
        <p className="text-ink/70">Seu carrinho está vazio.</p>
        <Link href="/" className="btn">
          Ver peças
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Carrinho</h1>

      <ul className="divide-y divide-sand-200 rounded-lg border border-sand-200 bg-white">
        {lines.map((line) => (
          <li key={line.productId} className="flex items-center gap-4 p-4">
            <div className="w-20 shrink-0 overflow-hidden rounded">
              <ProductImage name={line.name} imageUrl={line.imageUrl} />
            </div>

            <div className="flex-1">
              <Link href={`/produtos/${line.slug}`} className="font-medium hover:underline">
                {line.name}
              </Link>
              <p className="text-sm text-ink/70">{formatBRL(line.unitPriceCents)}</p>
              {line.stock === 0 ? (
                <p className="text-sm text-red-700">Esgotado — remova para continuar.</p>
              ) : line.quantity < line.requestedQuantity ? (
                <p className="text-sm text-amber-700">Só há {line.stock} disponível(is).</p>
              ) : null}
            </div>

            {line.stock > 1 && (
              <form action={updateCartItem} className="flex items-center gap-2">
                <input type="hidden" name="productId" value={line.productId} />
                <input
                  type="number"
                  name="quantity"
                  min={0}
                  max={line.stock}
                  defaultValue={line.quantity}
                  aria-label={`Quantidade de ${line.name}`}
                  className="input w-16"
                />
                <button type="submit" className="btn-ghost">
                  Atualizar
                </button>
              </form>
            )}

            <p className="w-24 text-right font-medium">{formatBRL(line.lineTotalCents)}</p>

            <form action={removeFromCart}>
              <input type="hidden" name="productId" value={line.productId} />
              <button type="submit" className="btn-ghost" aria-label={`Remover ${line.name}`}>
                ✕
              </button>
            </form>
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-end gap-6">
        <p>
          Subtotal: <strong>{formatBRL(subtotalCents)}</strong>{" "}
          <span className="text-sm text-ink/60">(frete calculado no checkout)</span>
        </p>
        {hasAvailable ? (
          <Link href="/checkout" className="btn">
            Finalizar compra
          </Link>
        ) : (
          <span className="btn" aria-disabled>
            Finalizar compra
          </span>
        )}
      </div>
    </div>
  );
}
