import Link from "next/link";
import { cartCount } from "@/lib/cart";

// Cabeçalho com carrinho e rodapé das páginas públicas da loja.
export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const count = await cartCount();

  return (
    <>
      <header className="border-b border-sand-200 bg-white/70">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="font-serif text-2xl text-clay-700">
            Ateliê
          </Link>
          <Link href="/carrinho" className="btn-ghost">
            Carrinho{count > 0 ? ` (${count})` : ""}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>

      <footer className="border-t border-sand-200 py-6 text-center text-sm text-ink/70">
        <Link href="/privacidade" className="underline">
          Política de privacidade
        </Link>
      </footer>
    </>
  );
}
