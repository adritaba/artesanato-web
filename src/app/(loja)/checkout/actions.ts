"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { getCartDetails, writeCart } from "@/lib/cart";
import { createPreference } from "@/lib/mercadopago";
import { cancelPendingOrder, createOrder, OutOfStockError } from "@/lib/orders";
import { checkoutSchema, type CheckoutState } from "./schema";

type StartResult = { ok: true; initPoint: string } | { ok: false; error: string };

async function startCheckout(data: z.infer<typeof checkoutSchema>): Promise<StartResult> {
  const { lines } = await getCartDetails();
  const items = lines
    .filter((l) => l.quantity > 0)
    .map((l) => ({ productId: l.productId, quantity: l.quantity }));
  if (items.length === 0) return { ok: false, error: "Seu carrinho está vazio." };

  let created: Awaited<ReturnType<typeof createOrder>>;
  try {
    created = await createOrder(
      {
        customerName: data.name,
        customerEmail: data.email,
        customerPhone: data.phone,
        shipping: {
          zip: data.zip,
          street: data.street,
          number: data.number,
          complement: data.complement,
          district: data.district,
          city: data.city,
          state: data.state,
        },
      },
      items,
    );
  } catch (err) {
    if (err instanceof OutOfStockError) return { ok: false, error: err.message };
    throw err;
  }

  try {
    const pref = await createPreference(created.order, created.items);
    await db
      .update(orders)
      .set({ mpPreferenceId: pref.id })
      .where(eq(orders.id, created.order.id));
    return { ok: true, initPoint: pref.initPoint };
  } catch (err) {
    // Sem pagamento possível: devolve as peças ao estoque.
    await cancelPendingOrder(created.order.id);
    throw err;
  }
}

export async function placeOrder(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const parsed = checkoutSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Revise os campos destacados.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  let result: StartResult;
  try {
    result = await startCheckout(parsed.data);
  } catch (err) {
    console.error("Falha ao iniciar checkout", err);
    return { error: "Não foi possível iniciar o pagamento. Tente novamente em instantes." };
  }
  if (!result.ok) return { error: result.error };

  await writeCart([]);
  redirect(result.initPoint); // fora do try: redirect() funciona lançando uma exceção
}
