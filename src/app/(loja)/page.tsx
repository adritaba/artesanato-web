import { ProductCard } from "@/components/product-card";
import { listActiveProducts } from "@/lib/products";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const items = await listActiveProducts();

  return (
    <section className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl">Peças feitas à mão</h1>
        <p className="mt-1 text-muted-foreground">Cada peça é única. Quando acaba, acabou.</p>
      </div>

      {items.length === 0 ? (
        <p className="text-muted-foreground">Nenhuma peça disponível no momento. Volte em breve!</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {items.map((p, i) => (
            <ProductCard key={p.id} product={p} priority={i < 4} />
          ))}
        </div>
      )}
    </section>
  );
}
