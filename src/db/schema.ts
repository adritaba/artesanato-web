import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    priceCents: integer("price_cents").notNull(),
    // Peças artesanais costumam ser únicas: o padrão é 1 em estoque.
    stock: integer("stock").notNull().default(1),
    active: boolean("active").notNull().default(true),
    // Peso e caixa da peça embalada, para cotar o frete (Melhor Envio). Padrão: peça pequena.
    weightGrams: integer("weight_grams").notNull().default(300),
    lengthCm: integer("length_cm").notNull().default(20),
    widthCm: integer("width_cm").notNull().default(15),
    heightCm: integer("height_cm").notNull().default(10),
    ...timestamps,
  },
  (t) => [
    check("products_stock_non_negative", sql`${t.stock} >= 0`),
    check("products_price_positive", sql`${t.priceCents} > 0`),
    check(
      "products_package_positive",
      sql`${t.weightGrams} > 0 AND ${t.lengthCm} > 0 AND ${t.widthCm} > 0 AND ${t.heightCm} > 0`,
    ),
  ],
);

/** Fotos do produto. A de menor `position` é a capa (vitrine, carrinho, redes sociais). */
export const productImages = pgTable(
  "product_images",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    // Endereço público da imagem (ex.: /uploads/products/12/abc.webp ou uma URL externa).
    url: text("url").notNull(),
    // Chave no armazenamento (src/lib/storage.ts); null para URLs externas, que não são apagadas.
    storageKey: text("storage_key"),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("product_images_product_idx").on(t.productId, t.position)],
);

/**
 * Banners de campanha no alto da página inicial (Black Friday, Natal...).
 * No ar = ativo e dentro do período (início/fim opcionais). Ordem pela menor `position`.
 */
/** Configurações da loja: sempre uma linha só (id = 1). */
export const storeSettings = pgTable(
  "store_settings",
  {
    id: integer("id").primaryKey().default(1),
    // Época do ano ativa (chaves de src/lib/seasonal-themes.ts). null = sem efeito.
    seasonalTheme: text("seasonal_theme"),
    ...timestamps,
  },
  (t) => [check("store_settings_single_row", sql`${t.id} = 1`)],
);

export const banners = pgTable(
  "banners",
  {
    id: serial("id").primaryKey(),
    // Texto alternativo da arte (leitores de tela); o texto da campanha vem desenhado na imagem.
    altText: text("alt_text").notNull(),
    // Destino ao clicar: caminho interno ("/produtos/x") ou URL https. null = sem link.
    linkUrl: text("link_url"),
    // Imagem larga (computador) e, opcional, uma mais alta para celular.
    desktopImageUrl: text("desktop_image_url").notNull(),
    desktopImageKey: text("desktop_image_key"),
    mobileImageUrl: text("mobile_image_url"),
    mobileImageKey: text("mobile_image_key"),
    position: integer("position").notNull().default(0),
    active: boolean("active").notNull().default(true),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    check("banners_period_valid", sql`${t.startsAt} IS NULL OR ${t.endsAt} IS NULL OR ${t.endsAt} > ${t.startsAt}`),
    index("banners_position_idx").on(t.position),
  ],
);

export type Banner = typeof banners.$inferSelect;

export const orderStatus = pgEnum("order_status", [
  "pending_payment",
  "paid",
  "in_production",
  "shipped",
  "delivered",
  "canceled",
]);

export type OrderStatus = (typeof orderStatus.enumValues)[number];

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    status: orderStatus("status").notNull().default("pending_payment"),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email").notNull(),
    customerPhone: text("customer_phone").notNull(),
    shippingZip: varchar("shipping_zip", { length: 9 }).notNull(),
    shippingStreet: text("shipping_street").notNull(),
    shippingNumber: text("shipping_number").notNull(),
    shippingComplement: text("shipping_complement"),
    shippingDistrict: text("shipping_district").notNull(),
    shippingCity: text("shipping_city").notNull(),
    shippingState: varchar("shipping_state", { length: 2 }).notNull(),
    subtotalCents: integer("subtotal_cents").notNull(),
    shippingCents: integer("shipping_cents").notNull(),
    // Entrega escolhida no checkout. Pedidos antigos (tabela fixa por UF) ficam com nome nulo.
    shippingService: text("shipping_service"),
    // Id do serviço no Melhor Envio (1 = PAC, 2 = SEDEX...); null na tabela fixa.
    shippingServiceId: integer("shipping_service_id"),
    shippingDeliveryDays: integer("shipping_delivery_days"),
    // true = frete da tabela fixa por UF (Melhor Envio desligado ou fora do ar na hora da compra).
    shippingEstimated: boolean("shipping_estimated").notNull().default(false),
    totalCents: integer("total_cents").notNull(),
    mpPreferenceId: text("mp_preference_id"),
    mpPaymentId: text("mp_payment_id").unique(),
    // Rastreio da entrega, preenchido ao marcar como enviado.
    trackingCode: text("tracking_code"),
    trackingUrl: text("tracking_url"),
    // LGPD: registro do consentimento com a política de privacidade.
    privacyConsentAt: timestamp("privacy_consent_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index("orders_status_idx").on(t.status), index("orders_email_idx").on(t.customerEmail)],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    // Cópia do nome e preço no momento da compra.
    productName: text("product_name").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    quantity: integer("quantity").notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

/**
 * "Avise-me quando chegar": e-mails de quem quer saber quando uma peça esgotada voltar.
 * Cada pessoa é avisada uma única vez (notified_at); o consentimento fica registrado (LGPD).
 */
export const stockAlerts = pgTable(
  "stock_alerts",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("stock_alerts_product_email_unique").on(t.productId, t.email), index("stock_alerts_pending_idx").on(t.productId, t.notifiedAt)],
);

export type StockAlert = typeof stockAlerts.$inferSelect;

/**
 * Visualizações das páginas de produto, somadas por dia (fuso de Brasília). Só o total:
 * nenhum dado de quem visitou. Alimenta as estatísticas do painel e a ordem "mais vistos" da vitrine.
 */
export const productViews = pgTable(
  "product_views",
  {
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    views: integer("views").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.productId, t.day] }), index("product_views_day_idx").on(t.day)],
);

/**
 * Contadores do limite de requisições (src/lib/rate-limit.ts), em janela fixa.
 * Ficam no Postgres para valer com mais de uma instância do app e sobreviver a reinícios.
 */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  count: integer("count").notNull(),
});

// ---------------------------------------------------------------------------
// Login do painel (Better Auth). Nomes de tabelas e campos seguem o padrão da
// biblioteca. Só existem administradores: o cadastro público fica desligado.
// ---------------------------------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  ...timestamps,
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    // Hash da senha (provider "credential").
    password: text("password"),
    ...timestamps,
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
