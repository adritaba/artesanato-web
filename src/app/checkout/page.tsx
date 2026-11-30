import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCartDetails } from "@/lib/cart";
import { formatBRL } from "@/lib/format";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Finalizar compra" };

export default async function CheckoutPage() {
  const { lines, subtotalCents } = await getCartDetails();
  const available = lines.filter((l) => l.quantity > 0);
  if (available.length === 0) redirect("/carrinho");

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
      <section>
        <h1 className="mb-6 font-serif text-3xl">Finalizar compra</h1>
        <CheckoutForm subtotalCents={subtotalCents} />
      </section>

      <aside className="h-fit space-y-3 rounded-lg border border-sand-200 bg-white p-4">
        <h2 className="font-medium">Resumo</h2>
        <ul className="space-y-2 text-sm">
          {available.map((l) => (
            <li key={l.productId} className="flex justify-between gap-2">
              <span>
                {l.quantity}× {l.name}
              </span>
              <span>{formatBRL(l.lineTotalCents)}</span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
