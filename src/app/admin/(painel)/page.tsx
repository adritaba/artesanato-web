import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { formatBRL } from "@/lib/format";
import { getDashboardStats } from "@/lib/orders";

export const metadata: Metadata = { title: "Resumo" };

function Stat({ label, value, href, hint }: { label: string; value: string | number; href?: string; hint?: string }) {
  const body = (
    <>
      <p className="text-sm text-ink/70">{label}</p>
      <p className="mt-1 text-3xl font-medium text-ink">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink/60">{hint}</p>}
    </>
  );
  const cls = "block rounded-lg border border-sand-200 bg-white p-4";
  return href ? (
    <Link href={href} className={`${cls} transition hover:shadow-md`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export default async function DashboardPage() {
  await requireAdmin();
  const s = await getDashboardStats();

  return (
    <div className="space-y-8">
      <h1 className="font-serif text-3xl">Resumo</h1>

      <section className="space-y-3">
        <h2 className="font-medium">Pedidos para cuidar</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat label="Pagos, aguardando produção" value={s.toProduce} href="/admin/pedidos?status=paid" />
          <Stat label="Em produção" value={s.inProduction} href="/admin/pedidos?status=in_production" />
          <Stat label="Enviados (a caminho)" value={s.shipped} href="/admin/pedidos?status=shipped" />
          <Stat
            label="Aguardando pagamento"
            value={s.pendingPayment}
            href="/admin/pedidos?status=pending_payment"
            hint="Expiram sozinhos após 90 min sem pagamento"
          />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-medium">Este mês</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat label="Vendas" value={s.monthOrders} hint="Pedidos com pagamento aprovado" />
          <Stat label="Faturamento" value={formatBRL(s.monthRevenueCents)} hint="Inclui frete" />
          <Stat label="Produtos à venda" value={s.activeProducts} href="/admin/produtos" />
          <Stat label="Esgotados" value={s.soldOutProducts} href="/admin/produtos" hint="Ativos com estoque 0" />
        </div>
      </section>
    </div>
  );
}
