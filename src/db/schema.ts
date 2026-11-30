import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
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
    imageUrl: text("image_url"),
    active: boolean("active").notNull().default(true),
    ...timestamps,
  },
  (t) => [
    check("products_stock_non_negative", sql`${t.stock} >= 0`),
    check("products_price_positive", sql`${t.priceCents} > 0`),
  ],
);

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
    totalCents: integer("total_cents").notNull(),
    mpPreferenceId: text("mp_preference_id"),
    mpPaymentId: text("mp_payment_id").unique(),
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

export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
