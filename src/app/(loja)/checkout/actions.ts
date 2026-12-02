"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { getCartDetails, writeCart } from "@/lib/cart";
import { createPreference } from "@/lib/mercadopago";
import { cancelPendingOrder, createOrder, OutOfStockError } from "@/lib/orders";
import { clientIp, hitRateLimit } from "@/lib/rate-limit";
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

/**
 * Limites de checkout. Uma compra real leva 1 ou 2 tentativas; acima disso é erro repetido
 * ou automação. Em dev os limites são 10× maiores para não atrapalhar os testes.
 */
const CHECKOUT_LIMITS = {
  perIp: { limit: 5, windowSeconds: 10 * 60 },
  perEmail: { limit: 5, windowSeconds: 60 * 60 },
};

async function checkoutRateLimited(email: string): Promise<string | null> {
  const factor = process.env.NODE_ENV === "production" ? 1 : 10;
  const ip = clientIp(await headers());
  const checks = [
    { key: `checkout:ip:${ip}`, ...CHECKOUT_LIMITS.perIp },
    { key: `checkout:email:${email.toLowerCase()}`, ...CHECKOUT_LIMITS.perEmail },
  ];
  for (const c of checks) {
    const r = await hitRateLimit(c.key, c.limit * factor, c.windowSeconds);
    if (!r.allowed) {
      console.warn(`Checkout bloqueado pelo limite: ${c.key} (${r.count} tentativas)`);
      const minutes = Math.max(1, Math.ceil(r.retryAfterSeconds / 60));
      return `Muitas tentativas de compra em pouco tempo. Aguarde ${minutes} minuto${minutes > 1 ? "s" : ""} e tente de novo.`;
    }
  }
  return null;
}

export async function placeOrder(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const parsed = checkoutSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Revise os campos destacados.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  // Cada checkout reserva estoque: limita tentativas por IP e por e-mail contra robôs.
  const blocked = await checkoutRateLimited(parsed.data.email);
  if (blocked) return { error: blocked };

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
