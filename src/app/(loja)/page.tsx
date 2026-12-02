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
        <p className="mt-1 text-ink/70">Cada peça é única. Quando acaba, acabou.</p>
      </div>

      {items.length === 0 ? (
        <p className="text-ink/70">Nenhum produto cadastrado ainda. Rode `pnpm db:seed`.</p>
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
