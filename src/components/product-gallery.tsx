"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { ProductImage } from "./product-image";

/** Foto principal + miniaturas clicáveis. Com uma foto (ou nenhuma), mostra só a principal. */
export function ProductGallery({ name, images }: { name: string; images: { id: number; url: string }[] }) {
  const [current, setCurrent] = useState(0);
  const main = images[current] ?? images[0];

  return (
    <div className="space-y-3">
      <ProductImage
        name={name}
        src={main?.url ?? null}
        sizes="(min-width: 768px) 50vw, 100vw"
        priority
        className="rounded-xl"
      />
      {images.length > 1 && (
        <div className="grid grid-cols-5 gap-2" role="list" aria-label="Fotos do produto">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              role="listitem"
              onClick={() => setCurrent(i)}
              aria-label={`Ver foto ${i + 1} de ${images.length}`}
              aria-current={i === current}
              className={cn(
                "overflow-hidden rounded-md ring-offset-2 transition focus-visible:ring-2 focus-visible:ring-ring",
                i === current ? "ring-2 ring-primary" : "opacity-70 hover:opacity-100",
              )}
            >
              <ProductImage name={`${name} — foto ${i + 1}`} src={img.url} sizes="100px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
