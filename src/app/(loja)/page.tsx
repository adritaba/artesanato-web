import { HomeBanners } from "@/components/home-banners";
import { MascotMessage } from "@/components/mascot";
import { ProductCard } from "@/components/product-card";
import { listActiveProducts } from "@/lib/products";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const items = await listActiveProducts();

  return (
    <section className="space-y-6">
      {/* data-tour: elementos destacados pelo tutorial "Como usar o site" (src/components/home-tour.ts); o botão fica no cabeçalho */}
      <div data-tour="banners" className="empty:hidden">
        <HomeBanners />
      </div>

      <div>
        <h1 className="font-serif text-3xl">Peças feitas à mão</h1>
        <p className="mt-1 text-muted-foreground">Cada peça é única. Quando acaba, acabou.</p>
      </div>

      {items.length === 0 ? (
        <MascotMessage mood="sad">
          <p>Nenhuma peça disponível no momento.</p>
          <p className="text-muted-foreground">Estamos tricotando novidades. Volte em breve!</p>
        </MascotMessage>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {items.map((p, i) => (
            <div key={p.id} data-tour={i === 0 ? "product-card" : undefined}>
              <ProductCard product={p} priority={i < 4} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
