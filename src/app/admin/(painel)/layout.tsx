import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { logout } from "./actions";

const NAV = [
  { href: "/admin", label: "Resumo" },
  { href: "/admin/pedidos", label: "Pedidos" },
  { href: "/admin/produtos", label: "Produtos" },
  { href: "/admin/estatisticas", label: "Estatísticas" },
  { href: "/admin/banners", label: "Banners" },
  { href: "/admin/epocas", label: "Épocas do ano" },
  { href: "/admin/administradores", label: "Administradores" },
];

// Moldura das páginas protegidas. Cada página e action também chama requireAdmin():
// o layout não é reexecutado em toda navegação e não protege Server Actions.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAdmin();

  return (
    <>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/admin" className="font-serif text-xl text-clay-700">
            Ateliê <span className="text-sm text-muted-foreground">painel</span>
          </Link>
          <nav className="flex flex-wrap gap-1">
            {NAV.map((item) => (
              <Button key={item.href} asChild variant="ghost">
                <Link href={item.href}>{item.label}</Link>
              </Button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <Button asChild variant="link">
              <Link href="/" target="_blank">
                Ver loja
              </Link>
            </Button>
            <Button asChild variant="ghost" title="Minha conta: trocar senha">
              <Link href="/admin/conta">{user.name}</Link>
            </Button>
            <form action={logout}>
              <Button type="submit" variant="outline">
                Sair
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
    </>
  );
}
