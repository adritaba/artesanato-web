import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { banners, type Banner } from "@/db/schema";
import { ImageUploadError, processUploadedImage } from "@/lib/image-processing";
import { getStorage } from "@/lib/storage";
import { reportError } from "@/lib/monitoring";

/** Arte para computador: larga, 3:1. Recortada ao centro se vier em outra proporção. */
export const DESKTOP_SIZE = { width: 1800, height: 600 } as const;
/** Arte opcional para celular: 4:3, para o texto da arte não ficar pequeno. */
export const MOBILE_SIZE = { width: 1200, height: 900 } as const;

// ---------------------------------------------------------------------------
// Datas: o painel usa <input type="datetime-local"> no horário de Brasília.
// O Brasil não tem horário de verão desde 2019, então o fuso é sempre -03:00.
// ---------------------------------------------------------------------------

const LOCAL_DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** "2026-11-27T00:00" (horário de Brasília) → Date. null se vazio ou inválido. */
export function parseBrasiliaDateTime(value: string): Date | null {
  if (!LOCAL_DATETIME_RE.test(value)) return null;
  const date = new Date(`${value}:00-03:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

const brasiliaParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Date → "2026-11-27T00:00" no horário de Brasília, para preencher o datetime-local. */
export function toBrasiliaInput(date: Date | null): string {
  if (!date) return "";
  const p = Object.fromEntries(brasiliaParts.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// ---------------------------------------------------------------------------
// Formulário
// ---------------------------------------------------------------------------

/** Caminho interno ("/produtos/x", não "//...") ou URL http(s). */
function isValidLink(value: string): boolean {
  if (value.startsWith("/")) return !value.startsWith("//") && !value.includes("\\");
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

const optionalDate = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const date = parseBrasiliaDateTime(v);
    if (!date) {
      ctx.addIssue({ code: "custom", message: "Data inválida" });
      return z.NEVER;
    }
    return date;
  });

export const bannerFormSchema = z
  .object({
    altText: z
      .string()
      .trim()
      .min(3, "Descreva o banner (mínimo 3 caracteres)")
      .max(200, "Máximo de 200 caracteres"),
    linkUrl: z
      .string()
      .trim()
      .max(500)
      .optional()
      .transform((v) => v || null)
      .refine((v) => v === null || isValidLink(v), "Use um caminho do site (ex.: /produtos/vaso) ou um endereço https://"),
    startsAt: optionalDate,
    endsAt: optionalDate,
    active: z
      .string()
      .optional()
      .transform((v) => v === "on"),
    removeMobileImage: z
      .string()
      .optional()
      .transform((v) => v === "on"),
  })
  .refine((v) => !v.startsAt || !v.endsAt || v.endsAt > v.startsAt, {
    message: "O fim precisa ser depois do início",
    path: ["endsAt"],
  });

export type BannerFormFields = keyof z.input<typeof bannerFormSchema> | "desktopImage" | "mobileImage";
export type BannerInput = z.output<typeof bannerFormSchema>;

/** Arquivo enviado no campo, ou null se o campo veio vazio. */
export function fileFrom(formData: FormData, name: string): File | null {
  const f = formData.get(name);
  return f instanceof File && f.size > 0 ? f : null;
}

// ---------------------------------------------------------------------------
// Situação
// ---------------------------------------------------------------------------

export type BannerStatus = "live" | "scheduled" | "ended" | "inactive";

export function bannerStatus(b: Pick<Banner, "active" | "startsAt" | "endsAt">, now = new Date()): BannerStatus {
  if (!b.active) return "inactive";
  if (b.endsAt && b.endsAt <= now) return "ended";
  if (b.startsAt && b.startsAt > now) return "scheduled";
  return "live";
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

export function listAllBanners(): Promise<Banner[]> {
  return db.select().from(banners).orderBy(asc(banners.position), asc(banners.id));
}

export async function getBannerById(id: number): Promise<Banner | null> {
  const [b] = await db.select().from(banners).where(eq(banners.id, id));
  return b ?? null;
}

/** Banners no ar agora (ativos e dentro do período), na ordem do painel. */
export function listLiveBanners(): Promise<Banner[]> {
  const now = sql`now()`;
  return db
    .select()
    .from(banners)
    .where(
      and(
        eq(banners.active, true),
        or(isNull(banners.startsAt), lte(banners.startsAt, now)),
        or(isNull(banners.endsAt), gt(banners.endsAt, now)),
      ),
    )
    .orderBy(asc(banners.position), asc(banners.id));
}

// ---------------------------------------------------------------------------
// Gravação
// ---------------------------------------------------------------------------

type StoredImage = { url: string; key: string };

/** Apaga arquivos do armazenamento sem interromper o fluxo (o registro no banco já mudou). */
async function deleteFiles(keys: (string | null | undefined)[]) {
  for (const key of keys) {
    if (!key) continue;
    try {
      await getStorage().delete(key);
    } catch (err) {
      await reportError(err, { area: "storage.delete", severity: "warning", extra: { key } });
    }
  }
}

/** Processa as duas imagens antes de gravar qualquer uma, para um erro não deixar arquivo órfão. */
async function storeImages(desktop: File | null, mobile: File | null) {
  const [d, m] = await Promise.all([
    desktop ? processUploadedImage(desktop, { fit: "cover", ...DESKTOP_SIZE }) : null,
    mobile ? processUploadedImage(mobile, { fit: "cover", ...MOBILE_SIZE }) : null,
  ]);
  const put = async (data: Uint8Array | null): Promise<StoredImage | null> => {
    if (!data) return null;
    const key = `banners/${randomUUID()}.webp`;
    const { url } = await getStorage().put(key, data, "image/webp");
    return { url, key };
  };
  return { desktop: await put(d), mobile: await put(m) };
}

export async function createBanner(input: BannerInput, desktop: File | null, mobile: File | null): Promise<Banner> {
  if (!desktop) throw new ImageUploadError("Envie a imagem para computador.");
  const images = await storeImages(desktop, mobile);
  try {
    const [{ next }] = await db
      .select({ next: sql<number>`coalesce(max(${banners.position}) + 1, 0)` })
      .from(banners);
    const [created] = await db
      .insert(banners)
      .values({
        altText: input.altText,
        linkUrl: input.linkUrl,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        active: input.active,
        desktopImageUrl: images.desktop!.url,
        desktopImageKey: images.desktop!.key,
        mobileImageUrl: images.mobile?.url ?? null,
        mobileImageKey: images.mobile?.key ?? null,
        position: Number(next),
      })
      .returning();
    return created;
  } catch (err) {
    await deleteFiles([images.desktop?.key, images.mobile?.key]);
    throw err;
  }
}

export async function updateBanner(
  id: number,
  input: BannerInput,
  desktop: File | null,
  mobile: File | null,
): Promise<Banner | null> {
  const current = await getBannerById(id);
  if (!current) return null;

  const images = await storeImages(desktop, mobile);
  const dropMobile = !images.mobile && input.removeMobileImage;
  try {
    const [updated] = await db
      .update(banners)
      .set({
        altText: input.altText,
        linkUrl: input.linkUrl,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        active: input.active,
        ...(images.desktop && { desktopImageUrl: images.desktop.url, desktopImageKey: images.desktop.key }),
        ...(images.mobile && { mobileImageUrl: images.mobile.url, mobileImageKey: images.mobile.key }),
        ...(dropMobile && { mobileImageUrl: null, mobileImageKey: null }),
      })
      .where(eq(banners.id, id))
      .returning();
    // Só depois de gravar: as imagens trocadas ou removidas saem do armazenamento.
    await deleteFiles([
      images.desktop ? current.desktopImageKey : null,
      images.mobile || dropMobile ? current.mobileImageKey : null,
    ]);
    return updated;
  } catch (err) {
    await deleteFiles([images.desktop?.key, images.mobile?.key]);
    throw err;
  }
}

export async function deleteBanner(id: number): Promise<void> {
  const [removed] = await db.delete(banners).where(eq(banners.id, id)).returning();
  if (!removed) return;
  await deleteFiles([removed.desktopImageKey, removed.mobileImageKey]);
}

/** Sobe ou desce o banner uma posição e regrava a ordem como 0, 1, 2... */
export async function moveBanner(id: number, to: "up" | "down"): Promise<void> {
  const ids = (await listAllBanners()).map((b) => b.id);
  const from = ids.indexOf(id);
  if (from < 0) return;
  ids.splice(from, 1);
  ids.splice(to === "up" ? Math.max(0, from - 1) : Math.min(ids.length, from + 1), 0, id);
  await db.transaction(async (tx) => {
    for (const [i, bannerId] of ids.entries()) {
      await tx.update(banners).set({ position: i }).where(eq(banners.id, bannerId));
    }
  });
}
