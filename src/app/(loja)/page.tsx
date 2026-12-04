import Link from "next/link";
import { HomeBanners } from "@/components/home-banners";
import { MascotMessage } from "@/components/mascot";
import { ProductCard } from "@/components/product-card";
import { Button } from "@/components/ui/button";
import { listStorefrontProducts, parseStorefrontSort, STOREFRONT_SORTS, type StorefrontSort } from "@/lib/stats";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ ordem?: string }> };

export default async function HomePage({ searchParams }: Props) {
  const sort = parseStorefrontSort((await searchParams).ordem);
  const items = await listStorefrontProducts(sort);

  return (
    <section className="space-y-6">
      {/* data-tour: elementos destacados pelo tutorial "Como usar o site" (src/components/home-tour.ts); o botão fica no cabeçalho */}
      <div data-tour="banners" className="empty:hidden">
        <HomeBanners />
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl">Peças feitas à mão</h1>
          <p className="mt-1 text-muted-foreground">Cada peça é única. Quando acaba, acabou.</p>
        </div>

        {items.length > 1 && (
          <nav aria-label="Ordenar peças" className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">Ordenar:</span>
            {(Object.keys(STOREFRONT_SORTS) as StorefrontSort[]).map((s) => (
              <Button
                key={s}
                asChild
                size="sm"
                variant={s === sort ? "default" : "outline"}
                className="rounded-full"
              >
                <Link
                  href={s === "nome" ? "/" : `/?ordem=${s}`}
                  scroll={false}
                  aria-current={s === sort ? "true" : undefined}
                >
                  {STOREFRONT_SORTS[s]}
                </Link>
              </Button>
            ))}
          </nav>
        )}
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
