"use client";

import { useActionState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uploadImages, type UploadImagesState } from "./actions";

export function UploadImagesForm({ productId }: { productId: number }) {
  const [state, formAction, pending] = useActionState<UploadImagesState, FormData>(uploadImages, {});

  return (
    // key: limpa o campo de arquivos depois de um envio bem-sucedido
    <form key={state.at} action={formAction} className="space-y-3">
      <input type="hidden" name="productId" value={productId} />
      <div className="space-y-2">
        <Label htmlFor="images">Adicionar fotos</Label>
        <Input
          id="images"
          name="images"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
          multiple
          required
        />
        <p className="text-xs text-muted-foreground">JPG, PNG, WebP, AVIF ou HEIC, até 10 MB cada.</p>
      </div>
      {state.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      {state.added && !pending && (
        <Alert>
          <AlertDescription>{state.added === 1 ? "1 foto adicionada." : `${state.added} fotos adicionadas.`}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Enviando…" : "Enviar fotos"}
      </Button>
    </form>
  );
}
