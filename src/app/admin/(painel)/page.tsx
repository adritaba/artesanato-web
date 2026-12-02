import type { Metadata } from "next";
import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { formatBRL } from "@/lib/format";
import { getDashboardStats } from "@/lib/orders";

export const metadata: Metadata = { title: "Resumo" };

function Stat({ label, value, href, hint }: { label: string; value: string | number; href?: string; hint?: string }) {
  const card = (
    <Card size="sm" className={href ? "h-full transition hover:shadow-md" : "h-full"}>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl font-medium">{value}</CardTitle>
      </CardHeader>
      {hint && (
        <CardContent>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </CardContent>
      )}
    </Card>
  );
  return href ? <Link href={href}>{card}</Link> : card;
}

export default async function DashboardPage() {
  await requireAdmin();
  const s = await getDashboardStats();

  return (
    <div className="space-y-8">
      <h1 className="font-serif text-3xl">Resumo</h1>

      {s.needsAttention > 0 && (
        <Alert variant="destructive">
          <AlertTitle>
            {s.needsAttention === 1
              ? "1 pedido pago depois de cancelado"
              : `${s.needsAttention} pedidos pagos depois de cancelados`}
          </AlertTitle>
          <AlertDescription>
            <p>
              O cliente pagou depois que o pedido expirou. Reative (se ainda houver as peças) ou estorne no Mercado
              Pago.{" "}
              <Link href="/admin/pedidos?atencao=1" className="font-medium underline">
                Ver pedidos
              </Link>
            </p>
          </AlertDescription>
        </Alert>
      )}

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
