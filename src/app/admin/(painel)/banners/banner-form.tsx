"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BannerFormFields } from "@/lib/banners";
import { saveBanner, type BannerFormState } from "./actions";

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif";

export type BannerFormValues = {
  id?: number;
  altText: string;
  linkUrl: string;
  startsAt: string;
  endsAt: string;
  active: boolean;
  desktopImageUrl?: string;
  mobileImageUrl?: string | null;
};

function FieldError({ errors, name }: { errors: BannerFormState["fieldErrors"]; name: BannerFormFields }) {
  const msg = errors?.[name]?.[0];
  return msg ? <p className="text-sm text-destructive">{msg}</p> : null;
}

export function BannerForm({
  initial,
  sizes,
}: {
  initial: BannerFormValues;
  sizes: { desktop: { width: number; height: number }; mobile: { width: number; height: number } };
}) {
  const [state, formAction, pending] = useActionState<BannerFormState, FormData>(saveBanner, {});
  const fe = state.fieldErrors;
  const { desktop, mobile } = sizes;

  return (
    <Card>
      {/* key: depois de salvar, recria o formulário (limpa os arquivos e mostra as imagens novas) */}
      <form key={state.at} action={formAction}>
        <CardContent className="space-y-6">
          {initial.id && <input type="hidden" name="bannerId" value={initial.id} />}

          <div className="space-y-2">
            <Label htmlFor="desktopImage">Imagem para computador {!initial.id && "(obrigatória)"}</Label>
            {initial.desktopImageUrl && (
              <Image
                src={initial.desktopImageUrl}
                alt="Imagem atual para computador"
                width={desktop.width}
                height={desktop.height}
                sizes="(min-width: 672px) 640px, 100vw"
                className="w-full rounded-md border"
              />
            )}
            <Input
              id="desktopImage"
              name="desktopImage"
              type="file"
              accept={ACCEPT}
              required={!initial.id}
              aria-invalid={!!fe?.desktopImage}
            />
            <p className="text-xs text-muted-foreground">
              Proporção 3:1 (ideal {desktop.width}×{desktop.height} px). Outras proporções são recortadas ao centro.
              {initial.id && " Envie só se quiser trocar a imagem."}
            </p>
            <FieldError errors={fe} name="desktopImage" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="mobileImage">Imagem para celular (opcional)</Label>
            {initial.mobileImageUrl && (
              <Image
                src={initial.mobileImageUrl}
                alt="Imagem atual para celular"
                width={mobile.width}
                height={mobile.height}
                sizes="240px"
                className="w-60 rounded-md border"
              />
            )}
            <Input id="mobileImage" name="mobileImage" type="file" accept={ACCEPT} />
            <p className="text-xs text-muted-foreground">
              Proporção 4:3 (ideal {mobile.width}×{mobile.height} px). Sem ela, o celular mostra a imagem para
              computador.
            </p>
            {initial.mobileImageUrl && (
              <div className="flex items-center gap-2">
                <Checkbox id="removeMobileImage" name="removeMobileImage" />
                <Label htmlFor="removeMobileImage">Remover a imagem para celular</Label>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="altText">Descrição da imagem</Label>
            <Input
              id="altText"
              name="altText"
              defaultValue={initial.altText}
              placeholder="Black Friday: até 30% de desconto em peças selecionadas"
              required
              aria-invalid={!!fe?.altText}
            />
            <p className="text-xs text-muted-foreground">
              O texto escrito na arte, para quem usa leitor de tela e caso a imagem não carregue.
            </p>
            <FieldError errors={fe} name="altText" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="linkUrl">Link ao clicar (opcional)</Label>
            <Input
              id="linkUrl"
              name="linkUrl"
              defaultValue={initial.linkUrl}
              placeholder="/produtos/vaso-de-ceramica"
              aria-invalid={!!fe?.linkUrl}
            />
            <FieldError errors={fe} name="linkUrl" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="startsAt">Início (opcional)</Label>
              <Input
                id="startsAt"
                name="startsAt"
                type="datetime-local"
                defaultValue={initial.startsAt}
                aria-invalid={!!fe?.startsAt}
              />
              <FieldError errors={fe} name="startsAt" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="endsAt">Fim (opcional)</Label>
              <Input
                id="endsAt"
                name="endsAt"
                type="datetime-local"
                defaultValue={initial.endsAt}
                aria-invalid={!!fe?.endsAt}
              />
              <FieldError errors={fe} name="endsAt" />
            </div>
          </div>
          <p className="-mt-3 text-xs text-muted-foreground">
            Horário de Brasília. Sem início, entra no ar ao salvar; sem fim, fica no ar até ser desativado.
          </p>

          <div className="flex items-center gap-2">
            <Checkbox id="active" name="active" defaultChecked={initial.active} />
            <Label htmlFor="active">Ativo (aparece na loja dentro do período)</Label>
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
        <CardFooter className="mt-6 gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Salvando…" : initial.id ? "Salvar alterações" : "Cadastrar banner"}
          </Button>
          <Button asChild variant="ghost">
            <Link href="/admin/banners">Voltar</Link>
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
