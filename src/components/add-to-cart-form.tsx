"use client";

import { CircleAlert, CircleCheck, Loader2, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { addToCart, type AddToCartState } from "@/app/(loja)/carrinho/actions";
import { StickyBuyBar } from "@/components/sticky-buy-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const FORM_ID = "adicionar-ao-carrinho";
const TOAST_MS = 6000;

/**
 * "Adicionar ao carrinho" sem sair da página: mostra um aviso com atalho para o carrinho
 * e atualiza o contador do cabeçalho. No celular, inclui a barra fixa de compra.
 */
export function AddToCartForm({
  productId,
  name,
  priceCents,
  stock,
  watchId,
}: {
  productId: number;
  name: string;
  priceCents: number;
  stock: number;
  /** id do bloco de compra observado pela barra fixa do celular. */
  watchId: string;
}) {
  const [state, formAction, pending] = useActionState<AddToCartState, FormData>(addToCart, {});
  const [toast, setToast] = useState<AddToCartState | null>(null);
  const soldOut = stock === 0;

  // Um aviso por envio (state.at muda a cada resposta), que some sozinho.
  useEffect(() => {
    if (!state.at) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reflete a resposta da Server Action
    setToast(state);
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [state]);

  const ok = toast?.status === "added" || toast?.status === "limited" || toast?.status === "already";

  return (
    <>
      <form id={FORM_ID} action={formAction} className="flex items-end gap-3 pt-2">
        <input type="hidden" name="productId" value={productId} />
        {stock > 1 && (
          <div className="space-y-2">
            <Label htmlFor="quantity">Quantidade</Label>
            <Input id="quantity" type="number" name="quantity" min={1} max={stock} defaultValue={1} className="h-9 w-20" />
          </div>
        )}
        <Button type="submit" size="lg" disabled={soldOut || pending}>
          {pending && <Loader2 className="animate-spin" />}
          {soldOut ? "Esgotado" : pending ? "Adicionando…" : "Adicionar ao carrinho"}
        </Button>
      </form>

      <StickyBuyBar name={name} priceCents={priceCents} soldOut={soldOut} pending={pending} formId={FORM_ID} watchId={watchId} />

      <div
        role="status"
        aria-live="polite"
        className={cn(
          // No celular fica acima da barra fixa de compra.
          "fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md transition-all duration-200 md:right-6 md:bottom-6 md:left-auto md:mx-0 md:w-96",
          toast ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
        )}
      >
        {toast && (
          <div className="flex items-start gap-3 rounded-xl border bg-card p-4 shadow-lg">
            {ok ? (
              <CircleCheck className="mt-0.5 size-5 shrink-0 text-green-700" aria-hidden />
            ) : (
              <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
            )}
            <div className="flex-1 space-y-2 text-sm">
              <p className="font-medium">{toast.message}</p>
              {ok && (
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <Link href="/carrinho">Ver carrinho</Link>
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setToast(null)}>
                    Continuar comprando
                  </Button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Fechar aviso"
              className="rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
