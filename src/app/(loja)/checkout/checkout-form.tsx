"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Separator } from "@/components/ui/separator";
import { formatBRL } from "@/lib/format";
import { shippingCostCents, UFS } from "@/lib/shipping";
import { cn } from "@/lib/utils";
import { placeOrder } from "./actions";
import type { CheckoutFields, CheckoutState } from "./schema";

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

function Field({
  label,
  name,
  errors,
  className,
  ...props
}: React.ComponentProps<typeof Input> & {
  label: string;
  name: CheckoutFields;
  errors?: CheckoutState["fieldErrors"];
}) {
  const error = errors?.[name]?.[0];
  const id = `checkout-${name}`;
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={name} aria-invalid={!!error} className="h-9" {...props} />
      <FieldError message={error} />
    </div>
  );
}

export function CheckoutForm({ subtotalCents }: { subtotalCents: number }) {
  const [state, formAction, pending] = useActionState(placeOrder, {});
  const [uf, setUf] = useState("");
  const shipping = uf ? shippingCostCents(uf) : null;
  const fe = state.fieldErrors;

  return (
    <form action={formAction} className="space-y-6">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-medium">Seus dados</legend>
        <Field label="Nome completo" name="name" autoComplete="name" required errors={fe} className="sm:col-span-2" />
        <Field label="E-mail" name="email" type="email" autoComplete="email" required errors={fe} />
        <Field label="Telefone" name="phone" type="tel" autoComplete="tel" required errors={fe} />
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-6">
        <legend className="mb-2 font-medium">Entrega</legend>
        <Field label="CEP" name="zip" autoComplete="postal-code" required errors={fe} className="sm:col-span-2" />
        <Field label="Rua" name="street" autoComplete="address-line1" required errors={fe} className="sm:col-span-4" />
        <Field label="Número" name="number" required errors={fe} className="sm:col-span-2" />
        <Field label="Complemento" name="complement" autoComplete="address-line2" errors={fe} className="sm:col-span-4" />
        <Field label="Bairro" name="district" required errors={fe} className="sm:col-span-2" />
        <Field label="Cidade" name="city" autoComplete="address-level2" required errors={fe} className="sm:col-span-3" />
        <div className="space-y-2 sm:col-span-1">
          <Label htmlFor="checkout-state">UF</Label>
          <NativeSelect
            id="checkout-state"
            name="state"
            required
            value={uf}
            onChange={(e) => setUf(e.target.value)}
            aria-invalid={!!fe?.state}
            className="w-full [&_select]:h-9"
          >
            <NativeSelectOption value="" disabled>
              —
            </NativeSelectOption>
            {UFS.map((u) => (
              <NativeSelectOption key={u} value={u}>
                {u}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldError message={fe?.state?.[0]} />
        </div>
      </fieldset>

      <Card size="sm">
        <CardContent className="space-y-1 text-sm">
          <p className="flex justify-between">
            <span>Subtotal</span> <span>{formatBRL(subtotalCents)}</span>
          </p>
          <p className="flex justify-between">
            <span>Frete</span>
            <span className={shipping === null ? "text-muted-foreground" : undefined}>
              {shipping !== null ? formatBRL(shipping) : "selecione a UF"}
            </span>
          </p>
          <Separator className="my-2" />
          <p className="flex justify-between text-base font-medium">
            <span>Total</span> <span>{formatBRL(subtotalCents + (shipping ?? 0))}</span>
          </p>
        </CardContent>
      </Card>

      <div className="space-y-2">
        <div className="flex items-start gap-2">
          <Checkbox id="checkout-consent" name="consent" required aria-invalid={!!fe?.consent} className="mt-0.5" />
          <Label htmlFor="checkout-consent" className="inline font-normal leading-snug">
            Li e aceito a{" "}
            <Link href="/privacidade" target="_blank" className="underline">
              política de privacidade
            </Link>
            . Meus dados serão usados apenas para processar e entregar este pedido.
          </Label>
        </div>
        <FieldError message={fe?.consent?.[0]} />
      </div>

      {state.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <Button type="submit" size="lg" className="h-11 w-full" disabled={pending}>
        {pending ? "Redirecionando..." : "Ir para o pagamento (Pix, cartão ou boleto)"}
      </Button>
    </form>
  );
}
