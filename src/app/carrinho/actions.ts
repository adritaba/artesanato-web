"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { MAX_CART_LINES, MAX_QUANTITY, readCart, writeCart } from "@/lib/cart";

function parseIntField(formData: FormData, name: string, fallback: number): number {
  const n = Number(formData.get(name) ?? fallback);
  return Number.isInteger(n) ? n : fallback;
}

export async function addToCart(formData: FormData): Promise<void> {
  const productId = parseIntField(formData, "productId", 0);
  if (productId <= 0) return;
  const quantity = Math.min(MAX_QUANTITY, Math.max(1, parseIntField(formData, "quantity", 1)));

  const items = await readCart();
  const existing = items.find((i) => i.productId === productId);
  if (existing) {
    existing.quantity = Math.min(MAX_QUANTITY, existing.quantity + quantity);
  } else if (items.length < MAX_CART_LINES) {
    items.push({ productId, quantity });
  }
  await writeCart(items);
  redirect("/carrinho");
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
