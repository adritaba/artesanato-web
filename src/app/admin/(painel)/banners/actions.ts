"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import {
  bannerFormSchema,
  createBanner,
  deleteBanner,
  fileFrom,
  moveBanner,
  updateBanner,
  type BannerFormFields,
} from "@/lib/banners";
import { ImageUploadError } from "@/lib/image-processing";
import { StorageNotConfiguredError } from "@/lib/storage";

export type BannerFormState = {
  error?: string;
  fieldErrors?: Partial<Record<BannerFormFields, string[]>>;
  saved?: boolean;
  /** Muda a cada gravação, para o formulário limpar os campos de arquivo. */
  at?: number;
};

function readId(formData: FormData): number | null {
  const id = Number(formData.get("bannerId"));
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Cria (sem bannerId) ou atualiza (com bannerId) um banner. */
export async function saveBanner(_prev: BannerFormState, formData: FormData): Promise<BannerFormState> {
  await requireAdmin();

  const fields = Object.fromEntries([...formData].filter(([, v]) => typeof v === "string"));
  const parsed = bannerFormSchema.safeParse(fields);
  if (!parsed.success) {
    return { error: "Revise os campos destacados.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const id = formData.get("bannerId") ? readId(formData) : null;
  if (formData.get("bannerId") && !id) return { error: "Banner inválido." };

  const desktop = fileFrom(formData, "desktopImage");
  const mobile = fileFrom(formData, "mobileImage");

  let createdId: number | null = null;
  try {
    if (id) {
      const updated = await updateBanner(id, parsed.data, desktop, mobile);
      if (!updated) return { error: "Banner não encontrado." };
    } else {
      if (!desktop) return { fieldErrors: { desktopImage: ["Envie a imagem para computador."] } };
      createdId = (await createBanner(parsed.data, desktop, mobile)).id;
    }
  } catch (err) {
    if (err instanceof ImageUploadError || err instanceof StorageNotConfiguredError) return { error: err.message };
    throw err;
  }

  revalidatePath("/", "layout");
  if (createdId) redirect(`/admin/banners/${createdId}?criado=1`);
  return { saved: true, at: Date.now() };
}

export async function moveBannerAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = readId(formData);
  const to = formData.get("to");
  if (!id || (to !== "up" && to !== "down")) return;
  await moveBanner(id, to);
  revalidatePath("/", "layout");
}

export async function removeBanner(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = readId(formData);
  if (!id) return;
  await deleteBanner(id);
  revalidatePath("/", "layout");
  redirect("/admin/banners");
}
