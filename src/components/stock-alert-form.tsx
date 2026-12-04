"use client";

import { BellRing, CircleCheck, Loader2 } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { requestStockAlert, type StockAlertState } from "@/app/(loja)/produtos/[slug]/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** "Avise-me quando chegar", na página de uma peça esgotada. */
export function StockAlertForm({ productId }: { productId: number }) {
  const [state, formAction, pending] = useActionState<StockAlertState, FormData>(requestStockAlert, {});

  if (state.ok) {
    return (
      <p role="status" className="flex items-start gap-2 rounded-lg border bg-card p-4 text-sm">
        <CircleCheck className="mt-0.5 size-4 shrink-0 text-green-700" aria-hidden />
        {state.message}
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-3 rounded-lg border bg-card p-4">
      <input type="hidden" name="productId" value={productId} />
      <h2 className="flex items-center gap-2 font-medium">
        <BellRing className="size-4" aria-hidden /> Avise-me quando chegar
      </h2>
      <p className="text-sm text-muted-foreground">
        Esta peça esgotou. Deixe seu e-mail e avisamos quando ela (ou uma igual) voltar.
      </p>
      <div className="flex flex-wrap gap-2">
        <Label htmlFor="aviso-email" className="sr-only">
          E-mail
        </Label>
        <Input
          id="aviso-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="seu@email.com"
          required
          aria-invalid={!!state.fieldError}
          className="h-9 min-w-0 flex-1"
        />
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Avise-me
        </Button>
      </div>
      {state.fieldError && <p className="text-sm text-destructive">{state.fieldError}</p>}
      <div className="flex items-start gap-2">
        <Checkbox id="aviso-consent" name="consent" required className="mt-0.5" />
        <Label htmlFor="aviso-consent" className="inline text-xs leading-snug font-normal text-muted-foreground">
          Aceito receber um único e-mail quando a peça voltar, conforme a{" "}
          <Link href="/privacidade" target="_blank" className="underline">
            política de privacidade
          </Link>
          .
        </Label>
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
