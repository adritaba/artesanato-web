import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { orderStatus, type OrderStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatBRL, formatDateTime, ORDER_STATUS_LABEL } from "@/lib/format";
import { listOrders } from "@/lib/orders";
import { StatusBadge } from "../status-badge";

export const metadata: Metadata = { title: "Pedidos" };

type Props = { searchParams: Promise<{ status?: string; atencao?: string }> };

export default async function OrdersPage({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const needsAttention = params.atencao === "1";
  const status = needsAttention ? undefined : orderStatus.enumValues.find((s) => s === params.status);
  const rows = await listOrders({ status, needsAttention });

  const tabs: { label: string; href: string; active: boolean }[] = [
    { label: "Todos", href: "/admin/pedidos", active: !status && !needsAttention },
    ...orderStatus.enumValues.map((s: OrderStatus) => ({
      label: ORDER_STATUS_LABEL[s],
      href: `/admin/pedidos?status=${s}`,
      active: s === status,
    })),
    { label: "Pagos após cancelar", href: "/admin/pedidos?atencao=1", active: needsAttention },
  ];

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Pedidos</h1>

      <nav className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Button key={t.label} asChild size="sm" variant={t.active ? "default" : "outline"} className="rounded-full">
            <Link href={t.href}>{t.label}</Link>
          </Button>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="text-muted-foreground">Nenhum pedido{status || needsAttention ? " neste filtro" : ""}.</p>
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Pedido</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Destino</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>{formatDateTime(o.createdAt)}</TableCell>
                  <TableCell>
                    <Link href={`/admin/pedidos/${o.id}`} className="font-mono text-clay-700 hover:underline">
                      {o.id.slice(0, 8)}
                    </Link>
                  </TableCell>
                  <TableCell>{o.customerName}</TableCell>
                  <TableCell>
                    {o.shippingCity}/{o.shippingState}
                  </TableCell>
                  <TableCell className="text-right">{formatBRL(o.totalCents)}</TableCell>
                  <TableCell>
                    <StatusBadge status={o.status} paidAfterCancel={o.status === "canceled" && !!o.mpPaymentId} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      {rows.length === 100 && <p className="text-xs text-muted-foreground">Mostrando os 100 mais recentes.</p>}
    </div>
  );
}
