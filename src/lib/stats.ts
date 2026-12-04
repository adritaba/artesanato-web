import { and, eq, getTableColumns, gte, inArray, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, products, productViews } from "@/db/schema";
import { coverUrlSql } from "@/lib/product-cover";
import { SOLD_STATUSES } from "@/lib/orders";

// ---------------------------------------------------------------------------
// Datas no fuso de Brasília (UTC-3, sem horário de verão desde 2019), calculadas no
// Postgres a partir de UTC: não depende do fuso da sessão nem da base de fusos do servidor.
// ---------------------------------------------------------------------------

/** Data de hoje em Brasília. */
const todayBrt = sql`((now() at time zone 'UTC') - interval '3 hours')::date`;

/** Primeiro dia (em Brasília) de um período de `days` dias que termina hoje. */
function firstDayBrt(days: number): SQL {
  return sql`(${todayBrt} - ${days - 1}::int)`;
}

/** Meia-noite de Brasília do primeiro dia do período, como timestamptz (para comparar com created_at). */
function periodStartSql(days: number): SQL {
  return sql`((${firstDayBrt(days)} + time '03:00') at time zone 'UTC')`;
}

// ---------------------------------------------------------------------------
// Registro de visualizações
// ---------------------------------------------------------------------------

/**
 * Soma uma visualização ao produto no dia de hoje. Só conta produtos que existem e estão à venda.
 * @returns false se o produto não existe ou está inativo.
 */
export async function recordProductView(productId: number): Promise<boolean> {
  const result = await db.execute(sql`
    insert into ${productViews} (product_id, day, views)
    select ${products.id}, ${todayBrt}, 1 from ${products}
    where ${products.id} = ${productId} and ${products.active}
    on conflict (product_id, day) do update set views = ${productViews.views} + 1
  `);
  return (result.rowCount ?? (result as { affectedRows?: number }).affectedRows ?? 0) > 0;
}

/** Robôs que executam JavaScript (buscadores, prévias de links) não contam como visitas. */
export function isBotUserAgent(userAgent: string | null): boolean {
  if (!userAgent) return true;
  return /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp|telegram/i.test(userAgent);
}

// ---------------------------------------------------------------------------
// Períodos e ordenações
// ---------------------------------------------------------------------------

export const STATS_PERIODS = {
  "7d": { label: "7 dias", days: 7 },
  "30d": { label: "30 dias", days: 30 },
  "90d": { label: "90 dias", days: 90 },
  tudo: { label: "Desde o início", days: null },
} as const satisfies Record<string, { label: string; days: number | null }>;

export type StatsPeriod = keyof typeof STATS_PERIODS;

export function parseStatsPeriod(value: string | undefined): StatsPeriod {
  return value && value in STATS_PERIODS ? (value as StatsPeriod) : "30d";
}

export const STATS_SORTS = {
  vistos: "Mais vistos",
  vendidos: "Mais vendidos",
  faturamento: "Maior faturamento",
} as const;

export type StatsSort = keyof typeof STATS_SORTS;

export function parseStatsSort(value: string | undefined): StatsSort {
  return value && value in STATS_SORTS ? (value as StatsSort) : "vistos";
}

// ---------------------------------------------------------------------------
// Estatísticas do painel
// ---------------------------------------------------------------------------

export type ProductStatsRow = {
  id: number;
  name: string;
  slug: string;
  active: boolean;
  stock: number;
  coverUrl: string | null;
  views: number;
  /** Peças vendidas (soma das quantidades). */
  unitsSold: number;
  /** Pedidos pagos que incluem o produto. */
  orders: number;
  /** Valor das peças vendidas, sem frete. */
  revenueCents: number;
};

export type ProductStats = {
  rows: ProductStatsRow[];
  totals: { views: number; unitsSold: number; orders: number; revenueCents: number };
};

/** Pedidos/visualizações, em %. null quando não há visualizações. */
export function conversionRate(orderCount: number, views: number): number | null {
  if (views <= 0) return null;
  return (orderCount / views) * 100;
}

export function sortStatsRows(rows: ProductStatsRow[], sort: StatsSort): ProductStatsRow[] {
  const key = { vistos: "views", vendidos: "unitsSold", faturamento: "revenueCents" } as const;
  const k = key[sort];
  return [...rows].sort((a, b) => b[k] - a[k] || b.views - a.views || a.name.localeCompare(b.name, "pt-BR"));
}

/**
 * Visualizações e vendas por produto no período (`days` = null: desde o início).
 * Vendas = pedidos com pagamento aprovado e não cancelados (SOLD_STATUSES), pela data do pedido.
 */
export async function getProductStats(days: number | null): Promise<ProductStats> {
  const viewsFilter = days === null ? undefined : gte(productViews.day, sql`${firstDayBrt(days)}`);
  const viewRows = await db
    .select({ productId: productViews.productId, views: sql<number>`sum(${productViews.views})::int` })
    .from(productViews)
    .where(viewsFilter)
    .groupBy(productViews.productId);

  const salesFilter = and(
    inArray(orders.status, SOLD_STATUSES),
    days === null ? undefined : gte(orders.createdAt, sql`${periodStartSql(days)}`),
  );
  const salesRows = await db
    .select({
      productId: orderItems.productId,
      unitsSold: sql<number>`sum(${orderItems.quantity})::int`,
      orders: sql<number>`count(distinct ${orderItems.orderId})::int`,
      revenueCents: sql<number>`sum(${orderItems.quantity} * ${orderItems.unitPriceCents})::int`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(salesFilter)
    .groupBy(orderItems.productId);

  const all = await db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      active: products.active,
      stock: products.stock,
      coverUrl: coverUrlSql,
    })
    .from(products);

  const views = new Map(viewRows.map((r) => [r.productId, r.views]));
  const sales = new Map(salesRows.map((r) => [r.productId, r]));
  const rows = all.map((p) => {
    const s = sales.get(p.id);
    return {
      ...p,
      views: views.get(p.id) ?? 0,
      unitsSold: s?.unitsSold ?? 0,
      orders: s?.orders ?? 0,
      revenueCents: s?.revenueCents ?? 0,
    };
  });

  // Pedidos distintos no total (um pedido com duas peças conta uma vez).
  const [orderTotal] = await db
    .select({ orders: sql<number>`count(distinct ${orders.id})::int` })
    .from(orders)
    .where(salesFilter);

  return {
    rows,
    totals: {
      views: rows.reduce((n, r) => n + r.views, 0),
      unitsSold: rows.reduce((n, r) => n + r.unitsSold, 0),
      orders: orderTotal.orders,
      revenueCents: rows.reduce((n, r) => n + r.revenueCents, 0),
    },
  };
}

// ---------------------------------------------------------------------------
// Ordenação da vitrine
// ---------------------------------------------------------------------------

/** Janela usada para "mais vistos" e "mais vendidos" na vitrine: reflete o interesse recente. */
export const STOREFRONT_RANK_DAYS = 90;

export const STOREFRONT_SORTS = {
  nome: "Nome",
  "mais-vistos": "Mais vistos",
  "mais-vendidos": "Mais vendidos",
} as const;

export type StorefrontSort = keyof typeof STOREFRONT_SORTS;

export function parseStorefrontSort(value: string | undefined): StorefrontSort {
  return value && value in STOREFRONT_SORTS ? (value as StorefrontSort) : "nome";
}

// Nomes qualificados à mão, como em coverUrlSql: a subconsulta roda dentro de um select sobre `products`.
const recentViewsSql = sql<number>`(
  select coalesce(sum(pv.views), 0) from product_views pv
  where pv.product_id = "products"."id" and pv.day >= ${firstDayBrt(STOREFRONT_RANK_DAYS)}
)`;

const recentUnitsSoldSql = sql<number>`(
  select coalesce(sum(oi.quantity), 0) from order_items oi
  join orders o on o.id = oi.order_id
  where oi.product_id = "products"."id"
    and o.status in (${sql.join(SOLD_STATUSES.map((s) => sql`${s}`), sql`, `)})
    and o.created_at >= ${periodStartSql(STOREFRONT_RANK_DAYS)}
)`;

/**
 * Produtos ativos (vitrine), com a URL da capa, na ordem escolhida.
 * Nas ordens por popularidade, as peças disponíveis vêm antes das esgotadas.
 */
export async function listStorefrontProducts(sort: StorefrontSort = "nome") {
  const order: SQL[] =
    sort === "nome"
      ? [sql`${products.name} asc`]
      : [
          sql`(${products.stock} = 0) asc`,
          sort === "mais-vistos" ? sql`${recentViewsSql} desc` : sql`${recentUnitsSoldSql} desc`,
          sort === "mais-vistos" ? sql`${recentUnitsSoldSql} desc` : sql`${recentViewsSql} desc`,
          sql`${products.name} asc`,
        ];
  return db
    .select({ ...getTableColumns(products), coverUrl: coverUrlSql })
    .from(products)
    .where(eq(products.active, true))
    .orderBy(...order);
}

/**
 * "Você também pode gostar" na página do produto: outras peças à venda e com estoque,
 * as mais vistas e vendidas recentemente primeiro.
 */
export async function listRelatedProducts(excludeId: number, limit = 4) {
  return db
    .select({ ...getTableColumns(products), coverUrl: coverUrlSql })
    .from(products)
    .where(and(eq(products.active, true), sql`${products.stock} > 0`, sql`${products.id} <> ${excludeId}`))
    .orderBy(sql`${recentViewsSql} desc`, sql`${recentUnitsSoldSql} desc`, sql`${products.name} asc`)
    .limit(limit);
}
