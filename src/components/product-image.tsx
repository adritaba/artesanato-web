/**
 * Imagem do produto. Enquanto o upload para o R2 não existe, mostra um
 * placeholder com a inicial do nome quando não há imageUrl.
 */
export function ProductImage({
  name,
  imageUrl,
  className = "",
}: {
  name: string;
  imageUrl: string | null;
  className?: string;
}) {
  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- trocar por next/image ao configurar o domínio do R2
      <img src={imageUrl} alt={name} className={`aspect-square w-full object-cover ${className}`} />
    );
  }
  return (
    <div
      aria-hidden
      className={`flex aspect-square w-full items-center justify-center bg-gradient-to-br from-sand-100 to-sand-200 font-serif text-5xl text-clay-500 ${className}`}
    >
      {name.charAt(0)}
    </div>
  );
}
