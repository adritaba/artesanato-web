import { asc, eq } from "drizzle-orm";
import { ProductCard } from "@/components/product-card";
import { db } from "@/db";
import { products } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const items = await db
    .select()
    .from(products)
    .where(eq(products.active, true))
    .orderBy(asc(products.name));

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
          {items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </section>
  );
}
