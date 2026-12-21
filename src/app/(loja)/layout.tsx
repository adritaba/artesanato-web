import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { HeaderTour } from "@/components/header-tour";
import { Mascot } from "@/components/mascot";
import { SeasonalEffects } from "@/components/seasonal-effects";
import { TrustBadges } from "@/components/trust-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cartCount } from "@/lib/cart";
import { getSeasonalThemeOrNone } from "@/lib/store-settings";

// Cabeçalho com carrinho e rodapé das páginas públicas da loja.
export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [count, theme] = await Promise.all([cartCount(), getSeasonalThemeOrNone()]);

  return (
    <>
      {theme && <SeasonalEffects theme={theme} />}
      <header className="border-b bg-card/70">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:gap-4">
          <Link href="/" className="flex items-center gap-2 font-serif text-2xl text-clay-700">
            <Mascot pose="wave" animated={false} className="w-11" />
            Ateliê
          </Link>
          <HeaderTour />
          <Button asChild variant="ghost" className="hidden sm:inline-flex">
            <Link href="/sobre">Sobre o ateliê</Link>
          </Button>
          <Button asChild variant="ghost" size="lg" className="ml-auto">
            <Link href="/carrinho" data-tour="cart" aria-label={count > 0 ? `Carrinho, ${count} item(ns)` : "Carrinho"}>
              <ShoppingBag />
              Carrinho
              {count > 0 && <Badge className="ml-1">{count}</Badge>}
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>

      <footer className="space-y-4 border-t py-6 text-center text-sm text-muted-foreground">
        <TrustBadges className="px-4" />
        <nav aria-label="Rodapé" className="flex flex-wrap justify-center gap-x-2">
          <Button asChild variant="link" className="text-muted-foreground">
            <Link href="/sobre">Sobre o ateliê</Link>
          </Button>
          <Button asChild variant="link" className="text-muted-foreground">
            <Link href="/meus-pedidos">Meus pedidos</Link>
          </Button>
          <Button asChild variant="link" className="text-muted-foreground">
            <Link href="/privacidade">Política de privacidade</Link>
          </Button>
        </nav>
      </footer>
    </>
  );
}
