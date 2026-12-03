"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useActionState, useRef, useState, useTransition } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Separator } from "@/components/ui/separator";
import { formatBRL } from "@/lib/format";
import { describeOption, normalizeCep, ufFromCep, UFS, type ShippingOption } from "@/lib/shipping";
import { cn } from "@/lib/utils";
import { getShippingOptions, placeOrder, type ShippingQuoteResult } from "./actions";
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

/** Formas de entrega cotadas para o CEP; o cliente escolhe uma. */
function ShippingOptions({
  quote,
  loading,
  selected,
  onSelect,
  error,
}: {
  quote: ShippingQuoteResult | null;
  loading: boolean;
  selected: string;
  onSelect: (id: string) => void;
  error?: string;
}) {
  return (
    <fieldset className="space-y-2" aria-busy={loading}>
      <legend className="mb-2 font-medium">Forma de entrega</legend>
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Calculando o frete…
        </p>
      ) : !quote ? (
        <p className="text-sm text-muted-foreground">Informe o CEP para ver as opções de entrega.</p>
      ) : quote.error ? (
        <p className="text-sm text-destructive">{quote.error}</p>
      ) : (
        <div className="space-y-2" role="radiogroup">
          {quote.options.map((o) => (
            <label
              key={o.id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm transition-colors",
                selected === o.id ? "border-primary ring-1 ring-primary" : "hover:border-ring",
              )}
            >
              <input
                type="radio"
                name="shippingChoice"
                value={o.id}
                checked={selected === o.id}
                onChange={() => onSelect(o.id)}
                className="accent-[var(--primary)]"
              />
              <span className="flex-1">{describeOption(o)}</span>
              <span className="font-medium">{formatBRL(o.priceCents)}</span>
            </label>
          ))}
          {quote.estimated && (
            <p className="text-xs text-muted-foreground">Valor pela tabela da região; o prazo é informado por e-mail no envio.</p>
          )}
        </div>
      )}
      <FieldError message={error} />
    </fieldset>
  );
}

export function CheckoutForm({ subtotalCents }: { subtotalCents: number }) {
  const [state, formAction, pending] = useActionState(placeOrder, {});
  const [uf, setUf] = useState("");
  const [quote, setQuote] = useState<ShippingQuoteResult | null>(null);
  const [selected, setSelected] = useState("");
  const [quoting, startQuote] = useTransition();
  // CEP da última consulta: respostas de um CEP anterior (digitação rápida) são descartadas.
  const latestCep = useRef<string | null>(null);
  const fe = state.fieldErrors;
  const shipping: ShippingOption | undefined = quote?.options.find((o) => o.id === selected);

  const onCepChange = (value: string) => {
    const cep = normalizeCep(value);
    if (cep === latestCep.current) return;
    latestCep.current = cep;
    if (!cep) {
      setQuote(null);
      setSelected("");
      return;
    }
    const fromCep = ufFromCep(cep);
    if (fromCep) setUf(fromCep);
    startQuote(async () => {
      const result = await getShippingOptions(cep);
      if (latestCep.current !== cep) return;
      setQuote(result);
      // A mais barata vem primeiro: já fica escolhida.
      setSelected(result.options[0]?.id ?? "");
    });
  };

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
        <Field
          label="CEP"
          name="zip"
          autoComplete="postal-code"
          inputMode="numeric"
          maxLength={9}
          placeholder="00000-000"
          required
          errors={fe}
          className="sm:col-span-2"
          onChange={(e) => onCepChange(e.target.value)}
        />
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

      <ShippingOptions
        quote={quote}
        loading={quoting}
        selected={selected}
        onSelect={setSelected}
        error={fe?.shippingOption?.[0]}
      />
      <input type="hidden" name="shippingOption" value={selected} />

      <Card size="sm">
        <CardContent className="space-y-1 text-sm">
          <p className="flex justify-between">
            <span>Subtotal</span> <span>{formatBRL(subtotalCents)}</span>
          </p>
          <p className="flex justify-between">
            <span>Frete</span>
            <span className={shipping ? undefined : "text-muted-foreground"}>
              {shipping ? formatBRL(shipping.priceCents) : "informe o CEP"}
            </span>
          </p>
          <Separator className="my-2" />
          <p className="flex justify-between text-base font-medium">
            <span>Total</span> <span>{formatBRL(subtotalCents + (shipping?.priceCents ?? 0))}</span>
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

      <Button type="submit" size="lg" className="h-11 w-full" disabled={pending || quoting || !shipping}>
        {pending ? "Redirecionando..." : "Ir para o pagamento (Pix, cartão ou boleto)"}
      </Button>
    </form>
  );
}
