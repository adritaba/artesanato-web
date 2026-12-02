import { ArrowLeft, ArrowRight, Star } from "lucide-react";
import { ConfirmActionForm } from "@/components/confirm-action-form";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProductImage as ProductImageRow } from "@/lib/product-cover";
import { MAX_IMAGES_PER_PRODUCT } from "@/lib/product-images";
import { moveImage, removeImage } from "./actions";
import { UploadImagesForm } from "./upload-images-form";

function MoveButton({ productId, imageId, to, label, children, disabled }: {
  productId: number;
  imageId: number;
  to: "first" | "up" | "down";
  label: string;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <form action={moveImage}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="imageId" value={imageId} />
      <input type="hidden" name="to" value={to} />
      <Button type="submit" variant="outline" size="icon-sm" aria-label={label} title={label} disabled={disabled}>
        {children}
      </Button>
    </form>
  );
}

/** Galeria do produto no painel: capa, reordenar, remover e enviar novas fotos. */
export function ProductImagesManager({
  productId,
  productName,
  images,
  uploadsEnabled,
}: {
  productId: number;
  productName: string;
  images: ProductImageRow[];
  uploadsEnabled: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Fotos</CardTitle>
        <CardDescription>
          A primeira foto é a capa (vitrine e carrinho). Até {MAX_IMAGES_PER_PRODUCT} fotos; elas são reduzidas e os
          dados de localização (GPS) das fotos de celular são removidos.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {images.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma foto ainda.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {images.map((img, i) => (
              <li key={img.id} className="space-y-2">
                <div className="relative">
                  <ProductImage name={`${productName} — foto ${i + 1}`} src={img.url} sizes="200px" className="rounded-md" />
                  {i === 0 && <Badge className="absolute top-2 left-2">Capa</Badge>}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <MoveButton productId={productId} imageId={img.id} to="up" label="Mover para a esquerda" disabled={i === 0}>
                    <ArrowLeft />
                  </MoveButton>
                  <MoveButton
                    productId={productId}
                    imageId={img.id}
                    to="down"
                    label="Mover para a direita"
                    disabled={i === images.length - 1}
                  >
                    <ArrowRight />
                  </MoveButton>
                  {i > 0 && (
                    <MoveButton productId={productId} imageId={img.id} to="first" label="Usar como capa">
                      <Star />
                    </MoveButton>
                  )}
                  <div className="ml-auto">
                    <ConfirmActionForm
                      action={removeImage}
                      fields={{ productId: String(productId), imageId: String(img.id) }}
                      label="Remover"
                      title="Remover esta foto?"
                      description="A foto sai da loja e é apagada do armazenamento."
                      confirmLabel="Remover foto"
                      variant="destructive"
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        {uploadsEnabled ? (
          images.length < MAX_IMAGES_PER_PRODUCT && <UploadImagesForm productId={productId} />
        ) : (
          <p className="text-sm text-destructive">
            Upload desligado: defina STORAGE_DRIVER para habilitar o armazenamento de fotos neste ambiente.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
