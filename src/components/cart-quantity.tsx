"use client";

import { Minus, Plus } from "lucide-react";
import { useFormStatus } from "react-dom";
import { updateCartItem } from "@/app/(loja)/carrinho/actions";
import { cn } from "@/lib/utils";

/** Quantidade no carrinho com botões −/+: cada toque já atualiza, sem digitar nem confirmar. */
export function CartQuantity({
  productId,
  quantity,
  max,
  name,
}: {
  productId: number;
  quantity: number;
  /** Estoque disponível. */
  max: number;
  name: string;
}) {
  return (
    <form action={updateCartItem}>
      <input type="hidden" name="productId" value={productId} />
      <Stepper quantity={quantity} max={max} name={name} />
    </form>
  );
}

function Stepper({ quantity, max, name }: { quantity: number; max: number; name: string }) {
  const { pending, data } = useFormStatus();
  // Mostra o número novo enquanto o servidor confirma.
  const shown = pending && data ? Number(data.get("quantity")) : quantity;
  const button =
    "flex size-9 items-center justify-center text-foreground/80 transition hover:bg-secondary disabled:pointer-events-none disabled:opacity-40";

  return (
    <div className={cn("flex items-center rounded-md border bg-card", pending && "opacity-70")} aria-busy={pending}>
      <button
        type="submit"
        name="quantity"
        value={shown - 1}
        disabled={pending || shown <= 1}
        aria-label={`Diminuir a quantidade de ${name}`}
        className={cn(button, "rounded-l-md")}
      >
        <Minus className="size-4" />
      </button>
      <span className="w-8 text-center text-sm tabular-nums" aria-live="polite" aria-label={`Quantidade: ${shown}`}>
        {shown}
      </span>
      <button
        type="submit"
        name="quantity"
        value={shown + 1}
        disabled={pending || shown >= max}
        aria-label={`Aumentar a quantidade de ${name}`}
        title={shown >= max ? `Só há ${max} disponíveis` : undefined}
        className={cn(button, "rounded-r-md")}
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
