import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Foto do produto em formato quadrado, com next/image (redimensiona e serve em formato moderno).
 * Sem foto, mostra um quadro com a inicial do nome.
 */
export function ProductImage({
  name,
  src,
  sizes = "(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw",
  priority = false,
  className,
}: {
  name: string;
  src: string | null;
  /** Largura da imagem na tela, para o navegador baixar o tamanho certo. */
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  if (!src) {
    return (
      <div
        aria-hidden
        className={cn(
          "flex aspect-square w-full items-center justify-center bg-gradient-to-br from-secondary to-border font-serif text-5xl text-clay-500",
          className,
        )}
      >
        {name.charAt(0)}
      </div>
    );
  }
  return (
    <div className={cn("relative aspect-square w-full overflow-hidden bg-secondary", className)}>
      <Image
        src={src}
        alt={name}
        fill
        sizes={sizes}
        priority={priority}
        // URLs externas (cadastradas antes do upload) não passam pelo otimizador,
        // que exigiria liberar cada domínio em images.remotePatterns.
        unoptimized={/^https?:\/\//.test(src)}
        className="object-cover"
      />
    </div>
  );
}
