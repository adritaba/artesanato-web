"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { ProductFormFields } from "@/lib/products";
import { saveProduct, type ProductFormState } from "./actions";

export type ProductFormValues = {
  id?: number;
  name: string;
  slug: string;
  description: string;
  price: string;
  stock: number;
  imageUrl: string;
  active: boolean;
};

function FieldError({ errors, name }: { errors: ProductFormState["fieldErrors"]; name: ProductFormFields }) {
  const msg = errors?.[name]?.[0];
  return msg ? <span className="text-red-700">{msg}</span> : null;
}

export function ProductForm({ initial }: { initial: ProductFormValues }) {
  const [state, formAction, pending] = useActionState<ProductFormState, FormData>(saveProduct, {});
  const fe = state.fieldErrors;

  return (
    <form action={formAction} className="space-y-5 rounded-lg border border-sand-200 bg-white p-5">
      {initial.id && <input type="hidden" name="productId" value={initial.id} />}

      <label className="block space-y-1 text-sm">
        <span>Nome</span>
        <input name="name" defaultValue={initial.name} required className="input" aria-invalid={!!fe?.name} />
        <FieldError errors={fe} name="name" />
      </label>

      <label className="block space-y-1 text-sm">
        <span>Endereço na loja</span>
        <div className="flex items-center gap-1">
          <span className="text-ink/60">/produtos/</span>
          <input
            name="slug"
            defaultValue={initial.slug}
            placeholder="gerado a partir do nome"
            className="input"
            aria-invalid={!!fe?.slug}
          />
        </div>
        <FieldError errors={fe} name="slug" />
        {initial.id && (
          <span className="block text-xs text-ink/60">Mudar o endereço quebra links já compartilhados.</span>
        )}
      </label>

      <label className="block space-y-1 text-sm">
        <span>Descrição</span>
        <textarea name="description" defaultValue={initial.description} rows={5} className="input" />
        <FieldError errors={fe} name="description" />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1 text-sm">
          <span>Preço (R$)</span>
          <input
            name="price"
            defaultValue={initial.price}
            inputMode="decimal"
            placeholder="189,90"
            required
            className="input"
            aria-invalid={!!fe?.price}
          />
          <FieldError errors={fe} name="price" />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Estoque</span>
          <input
            name="stock"
            type="number"
            min={0}
            step={1}
            defaultValue={initial.stock}
            required
            className="input"
            aria-invalid={!!fe?.stock}
          />
          <FieldError errors={fe} name="stock" />
        </label>
      </div>

      <label className="block space-y-1 text-sm">
        <span>URL da imagem (opcional)</span>
        <input
          name="imageUrl"
          type="url"
          defaultValue={initial.imageUrl}
          placeholder="https://..."
          className="input"
          aria-invalid={!!fe?.imageUrl}
        />
        <FieldError errors={fe} name="imageUrl" />
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input name="active" type="checkbox" defaultChecked={initial.active} />
        <span>Ativo (aparece na loja)</span>
      </label>

      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.saved && !pending && (
        <p role="status" className="text-sm text-green-800">
          Alterações salvas.
        </p>
      )}

      <div className="flex items-center gap-3">
        <button type="submit" className="btn" disabled={pending}>
          {pending ? "Salvando…" : initial.id ? "Salvar alterações" : "Cadastrar produto"}
        </button>
        <Link href="/admin/produtos" className="btn-ghost">
          Voltar
        </Link>
      </div>
    </form>
  );
}
