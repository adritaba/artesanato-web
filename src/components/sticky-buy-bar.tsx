"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Barra fixa no rodapé do celular com preço e "Adicionar ao carrinho", que aparece quando o
 * botão principal sai da tela. Envia o mesmo formulário da página (atributo `form`), então a
 * quantidade escolhida vale também aqui.
 */
export function StickyBuyBar({
  name,
  priceCents,
  soldOut,
  pending = false,
  formId,
  watchId,
}: {
  name: string;
  priceCents: number;
  soldOut: boolean;
  /** Envio em andamento (desabilita o botão). */
  pending?: boolean;
  /** id do <form> de adicionar ao carrinho. */
  formId: string;
  /** id do bloco de compra observado: a barra aparece quando ele sai da tela. */
  watchId: string;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = document.getElementById(watchId);
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting));
    observer.observe(target);
    return () => observer.disconnect();
  }, [watchId]);

  return (
    <div
      aria-hidden={!visible}
      inert={!visible}
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 px-4 py-3 shadow-[0_-2px_8px_rgb(0_0_0/0.06)] backdrop-blur transition-transform duration-200 md:hidden",
        visible ? "translate-y-0" : "translate-y-full",
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{name}</p>
          <p className="font-medium text-clay-700">{formatBRL(priceCents)}</p>
        </div>
        <Button type="submit" form={formId} size="lg" disabled={soldOut || pending}>
          {pending && <Loader2 className="animate-spin" />}
          {soldOut ? "Esgotado" : pending ? "Adicionando…" : "Adicionar ao carrinho"}
        </Button>
      </div>
    </div>
  );
}
