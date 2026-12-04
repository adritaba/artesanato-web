import type { Metadata } from "next";
import Link from "next/link";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth";
import { formatBRL } from "@/lib/format";
import { listAllProducts } from "@/lib/products";
import { pendingAlertCounts } from "@/lib/stock-alerts";

export const metadata: Metadata = { title: "Produtos" };

export default async function AdminProductsPage() {
  await requireAdmin();
  const items = await listAllProducts();
  const waiting = await pendingAlertCounts(items.map((p) => p.id));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-serif text-3xl">Produtos</h1>
        <Button asChild>
          <Link href="/admin/produtos/novo">Novo produto</Link>
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="text-muted-foreground">Nenhum produto cadastrado.</p>
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-14">Foto</TableHead>
                <TableHead>Produto</TableHead>
                <TableHead className="text-right">Preço</TableHead>
                <TableHead className="text-right">Estoque</TableHead>
                <TableHead>Situação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <ProductImage name={p.name} src={p.coverUrl} sizes="40px" className="w-10 rounded text-base" />
                  </TableCell>
                  <TableCell>
                    <Link href={`/admin/produtos/${p.id}`} className="text-clay-700 hover:underline">
                      {p.name}
                    </Link>
                    {(waiting.get(p.id) ?? 0) > 0 && (
                      <Badge variant="outline" className="ml-2" title="Pedidos de “avise-me quando chegar”">
                        {waiting.get(p.id)} aguardando
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">{formatBRL(p.priceCents)}</TableCell>
                  <TableCell className={p.stock === 0 ? "text-right text-destructive" : "text-right"}>{p.stock}</TableCell>
                  <TableCell>
                    {!p.active ? (
                      <Badge variant="outline">Inativo</Badge>
                    ) : p.stock === 0 ? (
                      <Badge variant="secondary" className="bg-amber-100 text-amber-900">
                        Na loja, esgotado
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="bg-green-100 text-green-900">
                        Na loja
                      </Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
