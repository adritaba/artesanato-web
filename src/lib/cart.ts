import { and, eq, getTableColumns, inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { products } from "@/db/schema";
import { coverUrlSql } from "@/lib/product-cover";

// Carrinho anônimo guardado em cookie httpOnly. Ele só guarda IDs e quantidades:
// preço e estoque são sempre lidos do banco, então não precisa de assinatura.
const COOKIE_NAME = "cart";
export const MAX_CART_LINES = 50;
export const MAX_QUANTITY = 99;

const cartSchema = z
  .array(
    z.object({
      productId: z.number().int().positive(),
      quantity: z.number().int().min(1).max(MAX_QUANTITY),
    }),
  )
  .max(MAX_CART_LINES);

export type CartItem = z.infer<typeof cartSchema>[number];

export async function readCart(): Promise<CartItem[]> {
  const raw = (await cookies()).get(COOKIE_NAME)?.value;
  if (!raw) return [];
  try {
    const parsed = cartSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** Só pode ser chamada em Server Actions ou Route Handlers. */
export async function writeCart(items: CartItem[]): Promise<void> {
  const store = await cookies();
  if (items.length === 0) {
    store.delete(COOKIE_NAME);
    return;
  }
  store.set(COOKIE_NAME, JSON.stringify(items), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function cartCount(): Promise<number> {
  return (await readCart()).reduce((sum, i) => sum + i.quantity, 0);
}

export type CartLine = {
  productId: number;
  slug: string;
  name: string;
  imageUrl: string | null;
  unitPriceCents: number;
  /** Quantidade efetiva, limitada ao estoque atual (0 = esgotado). */
  quantity: number;
  requestedQuantity: number;
  stock: number;
  lineTotalCents: number;
};

export async function getCartDetails(): Promise<{ lines: CartLine[]; subtotalCents: number }> {
  const items = await readCart();
  if (items.length === 0) return { lines: [], subtotalCents: 0 };

  const rows = await db
    .select({ ...getTableColumns(products), coverUrl: coverUrlSql })
    .from(products)
    .where(
      and(
        inArray(
          products.id,
          items.map((i) => i.productId),
        ),
        eq(products.active, true),
      ),
    );
  const byId = new Map(rows.map((r) => [r.id, r]));

  const lines = items.flatMap((item): CartLine[] => {
    const p = byId.get(item.productId);
    if (!p) return [];
    const quantity = Math.min(item.quantity, p.stock);
    return [
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        imageUrl: p.coverUrl,
        unitPriceCents: p.priceCents,
        quantity,
        requestedQuantity: item.quantity,
        stock: p.stock,
        lineTotalCents: quantity * p.priceCents,
      },
    ];
  });

  return { lines, subtotalCents: lines.reduce((s, l) => s + l.lineTotalCents, 0) };
}
