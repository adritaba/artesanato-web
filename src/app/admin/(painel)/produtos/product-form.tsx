"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ProductFormFields } from "@/lib/products";
import { saveProduct, type ProductFormState } from "./actions";

export type ProductFormValues = {
  id?: number;
  name: string;
  slug: string;
  description: string;
  price: string;
  stock: number;
  active: boolean;
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
};

function FieldError({ errors, name }: { errors: ProductFormState["fieldErrors"]; name: ProductFormFields }) {
  const msg = errors?.[name]?.[0];
  return msg ? <p className="text-sm text-destructive">{msg}</p> : null;
}

export function ProductForm({ initial }: { initial: ProductFormValues }) {
  const [state, formAction, pending] = useActionState<ProductFormState, FormData>(saveProduct, {});
  const fe = state.fieldErrors;

  return (
    <Card>
      <form action={formAction}>
        <CardContent className="space-y-5">
          {initial.id && <input type="hidden" name="productId" value={initial.id} />}

          <div className="space-y-2">
            <Label htmlFor="name">Nome</Label>
            <Input id="name" name="name" defaultValue={initial.name} required aria-invalid={!!fe?.name} />
            <FieldError errors={fe} name="name" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="slug">Endereço na loja</Label>
            <div className="flex items-center gap-1">
              <span className="text-sm text-muted-foreground">/produtos/</span>
              <Input
                id="slug"
                name="slug"
                defaultValue={initial.slug}
                placeholder="gerado a partir do nome"
                aria-invalid={!!fe?.slug}
              />
            </div>
            <FieldError errors={fe} name="slug" />
            {initial.id && <p className="text-xs text-muted-foreground">Mudar o endereço quebra links já compartilhados.</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Descrição</Label>
            <Textarea id="description" name="description" defaultValue={initial.description} rows={5} />
            <FieldError errors={fe} name="description" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="price">Preço (R$)</Label>
              <Input
                id="price"
                name="price"
                defaultValue={initial.price}
                inputMode="decimal"
                placeholder="189,90"
                required
                aria-invalid={!!fe?.price}
              />
              <FieldError errors={fe} name="price" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="stock">Estoque</Label>
              <Input
                id="stock"
                name="stock"
                type="number"
                min={0}
                step={1}
                defaultValue={initial.stock}
                required
                aria-invalid={!!fe?.stock}
              />
              <FieldError errors={fe} name="stock" />
            </div>
          </div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">Embalagem (para calcular o frete)</legend>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="weightGrams">Peso (g)</Label>
              <Input
                id="weightGrams"
                name="weightGrams"
                type="number"
                min={1}
                step={1}
                defaultValue={initial.weightGrams}
                required
                aria-invalid={!!fe?.weightGrams}
              />
              <FieldError errors={fe} name="weightGrams" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="lengthCm">Comprimento (cm)</Label>
              <Input
                id="lengthCm"
                name="lengthCm"
                type="number"
                min={1}
                step={1}
                defaultValue={initial.lengthCm}
                required
                aria-invalid={!!fe?.lengthCm}
              />
              <FieldError errors={fe} name="lengthCm" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="widthCm">Largura (cm)</Label>
              <Input
                id="widthCm"
                name="widthCm"
                type="number"
                min={1}
                step={1}
                defaultValue={initial.widthCm}
                required
                aria-invalid={!!fe?.widthCm}
              />
              <FieldError errors={fe} name="widthCm" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="heightCm">Altura (cm)</Label>
              <Input
                id="heightCm"
                name="heightCm"
                type="number"
                min={1}
                step={1}
                defaultValue={initial.heightCm}
                required
                aria-invalid={!!fe?.heightCm}
              />
              <FieldError errors={fe} name="heightCm" />
            </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Peça já embalada. O frete é cotado no Melhor Envio com estas medidas e o preço como valor segurado.
            </p>
          </fieldset>

          <div className="flex items-center gap-2">
            <Checkbox id="active" name="active" defaultChecked={initial.active} />
            <Label htmlFor="active">Ativo (aparece na loja)</Label>
          </div>

          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          {state.saved && !pending && (
            <Alert>
              <AlertDescription>Alterações salvas.</AlertDescription>
            </Alert>
          )}
        </CardContent>
        <CardFooter className="mt-5 gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Salvando…" : initial.id ? "Salvar alterações" : "Cadastrar produto"}
          </Button>
          <Button asChild variant="ghost">
            <Link href="/admin/produtos">Voltar</Link>
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
