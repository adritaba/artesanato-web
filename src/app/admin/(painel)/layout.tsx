import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { logout } from "./actions";

const NAV = [
  { href: "/admin", label: "Resumo" },
  { href: "/admin/pedidos", label: "Pedidos" },
  { href: "/admin/produtos", label: "Produtos" },
  { href: "/admin/administradores", label: "Administradores" },
];

// Moldura das páginas protegidas. Cada página e action também chama requireAdmin():
// o layout não é reexecutado em toda navegação e não protege Server Actions.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAdmin();

  return (
    <>
      <header className="border-b border-sand-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/admin" className="font-serif text-xl text-clay-700">
            Ateliê <span className="text-sm text-ink/60">painel</span>
          </Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="btn-ghost">
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <Link href="/" className="text-ink/60 hover:underline" target="_blank">
              Ver loja
            </Link>
            <span className="text-ink/70">{user.name}</span>
            <form action={logout}>
              <button type="submit" className="btn-ghost">
                Sair
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
    </>
  );
}
