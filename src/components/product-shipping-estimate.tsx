"use client";

import { Loader2, Truck } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { estimateProductShipping } from "@/app/(loja)/produtos/[slug]/actions";
import type { ShippingQuoteResult } from "@/app/(loja)/checkout/actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCep, lookupCep } from "@/lib/cep";
import { formatBRL } from "@/lib/format";
import { describeOption, normalizeCep } from "@/lib/shipping";

/** CEP da última consulta, para já calcular o frete nas próximas peças que o cliente abrir. */
const CEP_KEY = "atelie:cep";

/**
 * "Calcular frete" na página do produto: com o CEP, mostra as formas de entrega de uma unidade
 * da peça e a cidade (busca de CEP no navegador). O valor final é cotado de novo no checkout.
 */
export function ProductShippingEstimate({ productId }: { productId: number }) {
  const [zip, setZip] = useState("");
  const [place, setPlace] = useState<string | null>(null);
  const [quote, setQuote] = useState<ShippingQuoteResult | null>(null);
  const [pending, startQuote] = useTransition();
  const latest = useRef<string | null>(null);

  const quoteFor = (value: string) => {
    const masked = formatCep(value);
    setZip(masked);
    const cep = normalizeCep(masked);
    if (cep === latest.current) return;
    latest.current = cep;
    setPlace(null);
    if (!cep) {
      setQuote(null);
      return;
    }
    try {
      localStorage.setItem(CEP_KEY, cep);
    } catch {
      // sem armazenamento (navegação privada): só não lembra o CEP
    }
    void lookupCep(cep).then((r) => {
      if (latest.current === cep && r.status === "found") setPlace(`${r.address.city}/${r.address.state}`);
    });
    startQuote(async () => {
      const result = await estimateProductShipping(productId, cep);
      if (latest.current === cep) setQuote(result);
    });
  };

  // Calcula sozinho com o CEP usado antes neste navegador.
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(CEP_KEY);
    } catch {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza com o localStorage, que só existe no navegador
    if (saved && normalizeCep(saved)) quoteFor(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na montagem
  }, []);

  return (
    <section aria-labelledby="frete-titulo" className="space-y-3 rounded-lg border bg-card p-4">
      <h2 id="frete-titulo" className="flex items-center gap-2 font-medium">
        <Truck className="size-4" /> Calcular frete
      </h2>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="space-y-1">
          <Label htmlFor="frete-cep" className="sr-only">
            CEP
          </Label>
          <Input
            id="frete-cep"
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="00000-000"
            value={zip}
            onChange={(e) => quoteFor(e.target.value)}
            className="h-9 w-36"
          />
        </div>
        <a
          href="https://buscacepinter.correios.com.br/app/endereco/index.php"
          target="_blank"
          rel="noopener noreferrer"
          className="pb-2 text-sm text-muted-foreground underline hover:text-foreground"
        >
          Não sei meu CEP
        </a>
      </div>

      <div aria-live="polite" className="space-y-2 text-sm">
        {pending ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Calculando o frete…
          </p>
        ) : quote?.error ? (
          <p className="text-destructive">{quote.error}</p>
        ) : quote ? (
          <>
            {place && <p className="text-muted-foreground">Entrega para {place}:</p>}
            <ul className="space-y-1">
              {quote.options.map((o) => (
                <li key={o.id} className="flex justify-between gap-4">
                  <span>{describeOption(o)}</span>
                  <span className="font-medium">{formatBRL(o.priceCents)}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              {quote.estimated ? "Valor pela tabela da região. " : ""}Para uma unidade; o valor final é calculado no
              checkout com todas as peças do carrinho.
            </p>
          </>
        ) : null}
      </div>
    </section>
  );
}
