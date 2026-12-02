import { cn } from "@/lib/utils";

/**
 * Imagem do produto. Enquanto o upload de fotos não existe, mostra um
 * placeholder com a inicial do nome quando não há imageUrl.
 */
export function ProductImage({
  name,
  imageUrl,
  className,
}: {
  name: string;
  imageUrl: string | null;
  className?: string;
}) {
  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- trocar por next/image ao configurar o armazenamento de fotos
      <img src={imageUrl} alt={name} className={cn("aspect-square w-full object-cover", className)} />
    );
  }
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
