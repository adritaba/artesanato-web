import type { Metadata } from "next";
import Link from "next/link";
import { cartCount } from "@/lib/cart";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Ateliê — artesanato feito à mão", template: "%s | Ateliê" },
  description: "Peças artesanais únicas: cerâmica, tecelagem, madeira e bordado.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const count = await cartCount();

  return (
    <html lang="pt-BR">
      <body className="flex min-h-screen flex-col antialiased">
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
      </body>
    </html>
  );
}
