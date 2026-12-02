import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { formatBRL } from "@/lib/format";
import { listAllProducts } from "@/lib/products";

export const metadata: Metadata = { title: "Produtos" };

export default async function AdminProductsPage() {
  await requireAdmin();
  const items = await listAllProducts();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-serif text-3xl">Produtos</h1>
        <Link href="/admin/produtos/novo" className="btn">
          Novo produto
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="text-ink/70">Nenhum produto cadastrado.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-sand-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-sand-100 text-ink/70">
              <tr>
                <th className="px-4 py-2 font-medium">Produto</th>
                <th className="px-4 py-2 text-right font-medium">Preço</th>
                <th className="px-4 py-2 text-right font-medium">Estoque</th>
                <th className="px-4 py-2 font-medium">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-200">
              {items.map((p) => (
                <tr key={p.id} className="hover:bg-sand-50">
                  <td className="px-4 py-2">
                    <Link href={`/admin/produtos/${p.id}`} className="text-clay-700 hover:underline">
                      {p.name}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">{formatBRL(p.priceCents)}</td>
                  <td className={`px-4 py-2 text-right ${p.stock === 0 ? "text-red-700" : ""}`}>{p.stock}</td>
                  <td className="px-4 py-2">
                    {p.active ? (
                      p.stock === 0 ? (
                        <span className="text-amber-800">Na loja, esgotado</span>
                      ) : (
                        <span className="text-green-800">Na loja</span>
                      )
                    ) : (
                      <span className="text-ink/60">Inativo</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
