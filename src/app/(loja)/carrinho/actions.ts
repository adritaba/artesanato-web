"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { products } from "@/db/schema";
import { MAX_CART_LINES, MAX_QUANTITY, readCart, writeCart } from "@/lib/cart";

function parseIntField(formData: FormData, name: string, fallback: number): number {
  const n = Number(formData.get(name) ?? fallback);
  return Number.isInteger(n) ? n : fallback;
}

export type AddToCartState = {
  status?: "added" | "already" | "limited" | "error";
  message?: string;
  /** Muda a cada envio, para o aviso aparecer de novo mesmo com a mesma mensagem. */
  at?: number;
};

/**
 * Adiciona a peça sem sair da página: devolve o resultado para o aviso "Adicionado ✓"
 * e atualiza o contador do cabeçalho (revalidatePath do layout).
 */
export async function addToCart(_prev: AddToCartState, formData: FormData): Promise<AddToCartState> {
  const at = Date.now();
  const productId = parseIntField(formData, "productId", 0);
  if (productId <= 0) return { status: "error", message: "Peça inválida.", at };
  const quantity = Math.min(MAX_QUANTITY, Math.max(1, parseIntField(formData, "quantity", 1)));

  const [product] = await db
    .select({ stock: products.stock })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.active, true)));
  if (!product || product.stock === 0) return { status: "error", message: "Esta peça acabou de esgotar.", at };

  const items = await readCart();
  const existing = items.find((i) => i.productId === productId);
  const inCart = existing?.quantity ?? 0;
  if (inCart >= product.stock) {
    return {
      status: "already",
      message: product.stock === 1 ? "Esta peça única já está no seu carrinho." : "Você já tem todas as unidades disponíveis no carrinho.",
      at,
    };
  }
  if (!existing && items.length >= MAX_CART_LINES) {
    return { status: "error", message: "Seu carrinho está cheio. Finalize a compra ou remova alguma peça.", at };
  }

  // Nunca passa do estoque: o restante fica de fora, com aviso.
  const finalQuantity = Math.min(product.stock, inCart + quantity);
  if (existing) existing.quantity = finalQuantity;
  else items.push({ productId, quantity: finalQuantity });
  await writeCart(items);
  revalidatePath("/", "layout");

  const added = finalQuantity - inCart;
  if (added < quantity) {
    return { status: "limited", message: `Adicionamos ${added}: é o que temos disponível.`, at };
  }
  return { status: "added", message: added > 1 ? `${added} unidades adicionadas ao carrinho.` : "Adicionado ao carrinho.", at };
}

export async function updateCartItem(formData: FormData): Promise<void> {
  const productId = parseIntField(formData, "productId", 0);
  const quantity = Math.min(MAX_QUANTITY, parseIntField(formData, "quantity", 1));

  const items = (await readCart())
    .map((i) => (i.productId === productId ? { ...i, quantity } : i))
    .filter((i) => i.quantity > 0);
  await writeCart(items);
  revalidatePath("/carrinho");
}

export async function removeFromCart(formData: FormData): Promise<void> {
  const productId = parseIntField(formData, "productId", 0);
  await writeCart((await readCart()).filter((i) => i.productId !== productId));
  revalidatePath("/carrinho");
}
