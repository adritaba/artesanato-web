import type { Metadata } from "next";
import Link from "next/link";
import { orderStatus, type OrderStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatBRL, formatDateTime, ORDER_STATUS_LABEL } from "@/lib/format";
import { listOrders } from "@/lib/orders";
import { StatusBadge } from "../status-badge";

export const metadata: Metadata = { title: "Pedidos" };

type Props = { searchParams: Promise<{ status?: string }> };

export default async function OrdersPage({ searchParams }: Props) {
  await requireAdmin();
  const raw = (await searchParams).status;
  const status = orderStatus.enumValues.find((s) => s === raw);
  const rows = await listOrders({ status });

  const tabs: { label: string; value?: OrderStatus }[] = [
    { label: "Todos" },
    ...orderStatus.enumValues.map((s) => ({ label: ORDER_STATUS_LABEL[s], value: s })),
  ];

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl">Pedidos</h1>

      <nav className="flex flex-wrap gap-2 text-sm">
        {tabs.map((t) => (
          <Link
            key={t.label}
            href={t.value ? `/admin/pedidos?status=${t.value}` : "/admin/pedidos"}
            className={`rounded-full border px-3 py-1 ${
              t.value === status ? "border-clay-600 bg-clay-600 text-white" : "border-sand-200 bg-white"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="text-ink/70">Nenhum pedido{status ? " com este status" : ""}.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-sand-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-sand-100 text-ink/70">
              <tr>
                <th className="px-4 py-2 font-medium">Data</th>
                <th className="px-4 py-2 font-medium">Pedido</th>
                <th className="px-4 py-2 font-medium">Cliente</th>
                <th className="px-4 py-2 font-medium">Destino</th>
                <th className="px-4 py-2 text-right font-medium">Total</th>
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand-200">
              {rows.map((o) => (
                <tr key={o.id} className="hover:bg-sand-50">
                  <td className="whitespace-nowrap px-4 py-2">{formatDateTime(o.createdAt)}</td>
                  <td className="px-4 py-2">
                    <Link href={`/admin/pedidos/${o.id}`} className="font-mono text-clay-700 hover:underline">
                      {o.id.slice(0, 8)}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{o.customerName}</td>
                  <td className="px-4 py-2">
                    {o.shippingCity}/{o.shippingState}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">{formatBRL(o.totalCents)}</td>
                  <td className="px-4 py-2">
                    <StatusBadge status={o.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length === 100 && <p className="text-xs text-ink/60">Mostrando os 100 mais recentes.</p>}
    </div>
  );
}
