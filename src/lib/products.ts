import { and, asc, eq, getTableColumns, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { products, type Product } from "@/db/schema";
import { coverUrlSql } from "@/lib/product-cover";

/** "1.234,56", "189,90", "189.90" ou "189" → centavos. null se inválido. */
export function parsePriceToCents(raw: string): number | null {
  let s = raw.trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** Valor em centavos no formato do formulário: 18990 → "189,90". */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

/** "Vaso de Cerâmica Nº 2" → "vaso-de-ceramica-no-2" */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/º/g, "o")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export const productFormSchema = z.object({
  name: z.string().trim().min(3, "Informe o nome (mínimo 3 caracteres)").max(120),
  slug: z
    .string()
    .trim()
    .regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/, "Use só letras minúsculas, números e hífens")
    .max(80)
    .optional(),
  description: z.string().trim().max(5000).default(""),
  price: z
    .string()
    .transform((v, ctx) => {
      const cents = parsePriceToCents(v);
      if (cents === null || cents <= 0) {
        ctx.addIssue({ code: "custom", message: "Preço inválido (ex.: 189,90)" });
        return z.NEVER;
      }
      return cents;
    }),
  stock: z.coerce.number().int("Estoque deve ser inteiro").min(0, "Estoque não pode ser negativo").max(9999),
  active: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  // Peça embalada, para cotar o frete. Limites folgados dos Correios/transportadoras.
  weightGrams: z.coerce.number().int("Peso: use um número inteiro").min(1, "Peso: mínimo 1").max(30000, "Peso: máximo 30000"),
  lengthCm: z.coerce.number().int("Comprimento: use um número inteiro").min(1, "Comprimento: mínimo 1").max(200, "Comprimento: máximo 200"),
  widthCm: z.coerce.number().int("Largura: use um número inteiro").min(1, "Largura: mínimo 1").max(200, "Largura: máximo 200"),
  heightCm: z.coerce.number().int("Altura: use um número inteiro").min(1, "Altura: mínimo 1").max(200, "Altura: máximo 200"),
});

/** Valores sugeridos para uma peça pequena (os mesmos padrões do banco). */
export const DEFAULT_PACKAGE = { weightGrams: 300, lengthCm: 20, widthCm: 15, heightCm: 10 } as const;

export type ProductFormFields = keyof z.input<typeof productFormSchema>;
export type ProductInput = z.output<typeof productFormSchema>;

export class SlugTakenError extends Error {
  constructor(public readonly slug: string) {
    super(`Já existe um produto com o endereço "${slug}".`);
  }
}

async function ensureSlugFree(slug: string, exceptId?: number) {
  const [taken] = await db
    .select({ id: products.id })
    .from(products)
    .where(exceptId ? and(eq(products.slug, slug), ne(products.id, exceptId)) : eq(products.slug, slug));
  if (taken) throw new SlugTakenError(slug);
}

export async function createProduct(input: ProductInput): Promise<Product> {
  const slug = input.slug || slugify(input.name);
  await ensureSlugFree(slug);
  const [created] = await db
    .insert(products)
    .values({
      slug,
      name: input.name,
      description: input.description,
      priceCents: input.price,
      stock: input.stock,
      active: input.active,
      weightGrams: input.weightGrams,
      lengthCm: input.lengthCm,
      widthCm: input.widthCm,
      heightCm: input.heightCm,
    })
    .returning();
  return created;
}

/**
 * Atualiza um produto. Pedidos antigos não mudam: eles guardam nome e preço do momento da compra.
 * Produtos não são excluídos (há pedidos ligados a eles); desative para tirar da loja.
 */
export async function updateProduct(id: number, input: ProductInput): Promise<Product | null> {
  const slug = input.slug || slugify(input.name);
  await ensureSlugFree(slug, id);
  const [updated] = await db
    .update(products)
    .set({
      slug,
      name: input.name,
      description: input.description,
      priceCents: input.price,
      stock: input.stock,
      active: input.active,
      weightGrams: input.weightGrams,
      lengthCm: input.lengthCm,
      widthCm: input.widthCm,
      heightCm: input.heightCm,
    })
    .where(eq(products.id, id))
    .returning();
  return updated ?? null;
}

export type ProductWithCover = Product & { coverUrl: string | null };

/** Todos os produtos (painel), com a URL da capa. */
export async function listAllProducts(): Promise<ProductWithCover[]> {
  return db
    .select({ ...getTableColumns(products), coverUrl: coverUrlSql })
    .from(products)
    .orderBy(asc(products.name));
}

/** Produtos ativos (vitrine), com a URL da capa. */
export async function listActiveProducts(): Promise<ProductWithCover[]> {
  return db
    .select({ ...getTableColumns(products), coverUrl: coverUrlSql })
    .from(products)
    .where(eq(products.active, true))
    .orderBy(asc(products.name));
}

export async function getProductById(id: number): Promise<Product | null> {
  const [p] = await db.select().from(products).where(eq(products.id, id));
  return p ?? null;
}
