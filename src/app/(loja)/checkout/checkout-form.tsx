"use client";

import Link from "next/link";
import { CircleCheck, Loader2 } from "lucide-react";
import { useActionState, useRef, useState, useTransition } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Separator } from "@/components/ui/separator";
import { formatCep, lookupCep, type CepLookup } from "@/lib/cep";
import { formatPhone, suggestEmail } from "@/lib/contact-input";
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

/** Situação da busca do endereço pelo CEP, mostrada abaixo do campo. */
function CepStatus({ status }: { status: CepLookup["status"] | "loading" | null }) {
  if (!status) return null;
  const content = {
    loading: (
      <>
        <Loader2 className="size-4 animate-spin" /> Buscando o endereço…
      </>
    ),
    found: (
      <>
        <CircleCheck className="size-4 text-green-700" /> Endereço preenchido. Confira e informe o número.
      </>
    ),
    not_found: <>CEP não encontrado. Confira o número ou preencha o endereço abaixo.</>,
    unavailable: <>Não foi possível buscar o endereço agora. Preencha os campos abaixo.</>,
  }[status];
  return (
    <p
      role="status"
      className={cn(
        "flex items-center gap-2 text-sm",
        status === "not_found" ? "text-destructive" : "text-muted-foreground",
      )}
    >
      {content}
    </p>
  );
}

export function CheckoutForm({ subtotalCents }: { subtotalCents: number }) {
  const [state, formAction, pending] = useActionState(placeOrder, {});
  const [uf, setUf] = useState("");
  // Endereço controlado: preenchido pela busca do CEP e editável pelo cliente.
  const [email, setEmail] = useState("");
  const [emailSuggestion, setEmailSuggestion] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [zip, setZip] = useState("");
  const [street, setStreet] = useState("");
  const [district, setDistrict] = useState("");
  const [city, setCity] = useState("");
  const [cepStatus, setCepStatus] = useState<CepLookup["status"] | "loading" | null>(null);
  const streetRef = useRef<HTMLInputElement>(null);
  const numberRef = useRef<HTMLInputElement>(null);
  const [quote, setQuote] = useState<ShippingQuoteResult | null>(null);
  const [selected, setSelected] = useState("");
  const [quoting, startQuote] = useTransition();
  // CEP da última consulta: respostas de um CEP anterior (digitação rápida) são descartadas.
  const latestCep = useRef<string | null>(null);
  const fe = state.fieldErrors;
  const shipping: ShippingOption | undefined = quote?.options.find((o) => o.id === selected);

  const fillAddress = async (cep: string) => {
    setCepStatus("loading");
    const result = await lookupCep(cep);
    if (latestCep.current !== cep) return;
    setCepStatus(result.status);
    if (result.status !== "found") return;
    const a = result.address;
    // Um CEP novo é um endereço novo: substitui o que estava preenchido.
    setStreet(a.street);
    setDistrict(a.district);
    setCity(a.city);
    if (UFS.includes(a.state)) setUf(a.state);
    // Cidades com CEP único não têm rua no cadastro: o cliente começa por ela; senão, pelo número.
    (a.street ? numberRef : streetRef).current?.focus();
  };

  const onCepChange = (value: string) => {
    const masked = formatCep(value);
    setZip(masked);
    const cep = normalizeCep(masked);
    if (cep === latestCep.current) return;
    latestCep.current = cep;
    if (!cep) {
      setQuote(null);
      setSelected("");
      setCepStatus(null);
      return;
    }
    void fillAddress(cep);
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
        <div className="space-y-2">
          <Field
            label="E-mail"
            name="email"
            type="email"
            autoComplete="email"
            required
            errors={fe}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setEmailSuggestion(null);
            }}
            // Confere o domínio ao sair do campo: um e-mail errado faz o cliente perder todos os avisos do pedido.
            onBlur={() => setEmailSuggestion(suggestEmail(email))}
          />
          {emailSuggestion && (
            <p className="text-sm text-amber-800" role="status">
              Você quis dizer{" "}
              <button
                type="button"
                className="font-medium underline"
                onClick={() => {
                  setEmail(emailSuggestion);
                  setEmailSuggestion(null);
                }}
              >
                {emailSuggestion}
              </button>
              ?
            </p>
          )}
        </div>
        <Field
          label="Telefone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(00) 00000-0000"
          required
          errors={fe}
          value={phone}
          onChange={(e) => setPhone(formatPhone(e.target.value))}
        />
      </fieldset>

      {/* O CEP vem primeiro: ele preenche rua, bairro, cidade e UF e já calcula o frete. */}
      <fieldset className="grid gap-4 sm:grid-cols-6">
        <legend className="mb-2 font-medium">Entrega</legend>
        <div className="space-y-2 sm:col-span-6">
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
            <Field
              label="CEP"
              name="zip"
              autoComplete="postal-code"
              inputMode="numeric"
              placeholder="00000-000"
              required
              errors={fe}
              className="w-40"
              value={zip}
              onChange={(e) => onCepChange(e.target.value)}
            />
            <a
              href="https://buscacepinter.correios.com.br/app/endereco/index.php"
              target="_blank"
              rel="noopener noreferrer"
              className="pb-2 text-sm text-muted-foreground underline hover:text-foreground"
            >
              Não sei meu CEP
            </a>
          </div>
          <CepStatus status={cepStatus} />
        </div>
        <Field
          ref={streetRef}
          label="Rua"
          name="street"
          autoComplete="address-line1"
          required
          errors={fe}
          className="sm:col-span-4"
          value={street}
          onChange={(e) => setStreet(e.target.value)}
        />
        <Field ref={numberRef} label="Número" name="number" required errors={fe} className="sm:col-span-2" />
        <Field label="Complemento" name="complement" autoComplete="address-line2" errors={fe} className="sm:col-span-3" />
        <Field
          label="Bairro"
          name="district"
          required
          errors={fe}
          className="sm:col-span-3"
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
        />
        <Field
          label="Cidade"
          name="city"
          autoComplete="address-level2"
          required
          errors={fe}
          className="sm:col-span-5"
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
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
