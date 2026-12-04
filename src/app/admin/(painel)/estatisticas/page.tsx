import type { Metadata } from "next";
import Link from "next/link";
import { ProductImage } from "@/components/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth";
import { formatBRL } from "@/lib/format";
import {
  conversionRate,
  getProductStats,
  parseStatsPeriod,
  parseStatsSort,
  sortStatsRows,
  STATS_PERIODS,
  STATS_SORTS,
  type StatsPeriod,
  type StatsSort,
} from "@/lib/stats";

export const metadata: Metadata = { title: "Estatísticas" };

type Props = { searchParams: Promise<{ periodo?: string; ordem?: string }> };

const num = new Intl.NumberFormat("pt-BR");
const pct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function formatRate(rate: number | null): string {
  return rate === null ? "—" : `${pct.format(rate)}%`;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card size="sm" className="h-full">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl font-medium">{value}</CardTitle>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardHeader>
    </Card>
  );
}

export default async function StatsPage({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const period = parseStatsPeriod(params.periodo);
  const sort = parseStatsSort(params.ordem);
  const { rows, totals } = await getProductStats(STATS_PERIODS[period].days);
  const sorted = sortStatsRows(rows, sort);
  const hasData = totals.views > 0 || totals.unitsSold > 0;

  const href = (p: StatsPeriod, o: StatsSort) => `/admin/estatisticas?periodo=${p}&ordem=${o}`;

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="font-serif text-3xl">Estatísticas</h1>
        <p className="text-sm text-muted-foreground">
          Visualizações das páginas de produto e vendas (pedidos com pagamento aprovado, sem frete). Cada navegador
          conta uma visualização por produto por dia; robôs e administradores logados não contam.
        </p>
      </div>

      <nav aria-label="Período" className="flex flex-wrap gap-2">
        {(Object.keys(STATS_PERIODS) as StatsPeriod[]).map((p) => (
          <Button key={p} asChild size="sm" variant={p === period ? "default" : "outline"} className="rounded-full">
            <Link href={href(p, sort)}>{STATS_PERIODS[p].label}</Link>
          </Button>
        ))}
      </nav>

      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Visualizações" value={num.format(totals.views)} hint="Páginas de produto" />
        <Stat
          label="Peças vendidas"
          value={num.format(totals.unitsSold)}
          hint={`${num.format(totals.orders)} ${totals.orders === 1 ? "pedido" : "pedidos"}`}
        />
        <Stat label="Vendas em peças" value={formatBRL(totals.revenueCents)} hint="Sem frete" />
        <Stat
          label="Conversão"
          value={formatRate(conversionRate(totals.orders, totals.views))}
          hint="Pedidos ÷ visualizações"
        />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">Por produto</h2>
          <nav aria-label="Ordenar" className="flex flex-wrap gap-2">
            {(Object.keys(STATS_SORTS) as StatsSort[]).map((o) => (
              <Button key={o} asChild size="sm" variant={o === sort ? "secondary" : "ghost"}>
                <Link href={href(period, o)}>{STATS_SORTS[o]}</Link>
              </Button>
            ))}
          </nav>
        </div>

        {!hasData && (
          <p className="text-sm text-muted-foreground">
            Ainda não há visualizações nem vendas neste período. Os números aparecem conforme os clientes visitam a loja.
          </p>
        )}

        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead className="w-14" />
                <TableHead>Produto</TableHead>
                <TableHead className="text-right">Visualizações</TableHead>
                <TableHead className="text-right">Peças vendidas</TableHead>
                <TableHead className="text-right">Pedidos</TableHead>
                <TableHead className="text-right">Vendas em peças</TableHead>
                <TableHead className="text-right">Conversão</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((p, i) => (
                <TableRow key={p.id}>
                  <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
                  <TableCell>
                    <ProductImage name={p.name} src={p.coverUrl} sizes="40px" className="w-10 rounded text-base" />
                  </TableCell>
                  <TableCell>
                    <Link href={`/admin/produtos/${p.id}`} className="text-clay-700 hover:underline">
                      {p.name}
                    </Link>
                    {!p.active ? (
                      <Badge variant="outline" className="ml-2">
                        Inativo
                      </Badge>
                    ) : p.stock === 0 ? (
                      <Badge variant="secondary" className="ml-2 bg-amber-100 text-amber-900">
                        Esgotado
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{num.format(p.views)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num.format(p.unitsSold)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num.format(p.orders)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatBRL(p.revenueCents)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatRate(conversionRate(p.orders, p.views))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </section>
    </div>
  );
}
