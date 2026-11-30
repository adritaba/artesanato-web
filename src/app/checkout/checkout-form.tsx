"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { formatBRL } from "@/lib/format";
import { shippingCostCents, UFS } from "@/lib/shipping";
import { placeOrder } from "./actions";
import type { CheckoutFields, CheckoutState } from "./schema";

function Field({
  label,
  name,
  errors,
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: CheckoutFields;
  errors?: CheckoutState["fieldErrors"];
}) {
  const error = errors?.[name]?.[0];
  return (
    <label className={`block space-y-1 text-sm ${className}`}>
      <span>{label}</span>
      <input name={name} className="input" aria-invalid={!!error} {...props} />
      {error && <span className="text-red-700">{error}</span>}
    </label>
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
        <label className="block space-y-1 text-sm sm:col-span-1">
          <span>UF</span>
          <select
            name="state"
            required
            value={uf}
            onChange={(e) => setUf(e.target.value)}
            className="input"
          >
            <option value="" disabled>
              —
            </option>
            {UFS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          {fe?.state?.[0] && <span className="text-red-700">{fe.state[0]}</span>}
        </label>
      </fieldset>

      <div className="space-y-1 rounded-lg border border-sand-200 bg-white p-4 text-sm">
        <p className="flex justify-between">
          <span>Subtotal</span> <span>{formatBRL(subtotalCents)}</span>
        </p>
        <p className="flex justify-between">
          <span>Frete</span> <span>{shipping !== null ? formatBRL(shipping) : "selecione a UF"}</span>
        </p>
        <p className="flex justify-between text-base font-medium">
          <span>Total</span> <span>{formatBRL(subtotalCents + (shipping ?? 0))}</span>
        </p>
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" required className="mt-1" />
        <span>
          Li e aceito a{" "}
          <Link href="/privacidade" target="_blank" className="underline">
            política de privacidade
          </Link>
          . Meus dados serão usados apenas para processar e entregar este pedido.
        </span>
      </label>
      {fe?.consent?.[0] && <p className="text-sm text-red-700">{fe.consent[0]}</p>}

      {state.error && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          {state.error}
        </p>
      )}

      <button type="submit" className="btn w-full" disabled={pending}>
        {pending ? "Redirecionando..." : "Ir para o pagamento (Pix, cartão ou boleto)"}
      </button>
    </form>
  );
}
