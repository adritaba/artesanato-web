import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConfirmActionForm } from "@/components/confirm-action-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireAdmin } from "@/lib/auth";
import { DESKTOP_SIZE, getBannerById, MOBILE_SIZE, toBrasiliaInput } from "@/lib/banners";
import { removeBanner } from "../actions";
import { BannerForm } from "../banner-form";

export const metadata: Metadata = { title: "Editar banner" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ criado?: string }>;
};

export default async function EditBannerPage({ params, searchParams }: Props) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const banner = await getBannerById(id);
  if (!banner) notFound();
  const created = (await searchParams).criado === "1";

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-3xl">Editar banner</h1>
        <ConfirmActionForm
          action={removeBanner}
          fields={{ bannerId: String(banner.id) }}
          label="Remover banner"
          title="Remover este banner?"
          description="O banner sai da loja e as imagens são apagadas do armazenamento."
          confirmLabel="Remover banner"
          variant="destructive"
        />
      </div>
      {created && (
        <Alert>
          <AlertDescription>Banner cadastrado.</AlertDescription>
        </Alert>
      )}
      <BannerForm
        initial={{
          id: banner.id,
          altText: banner.altText,
          linkUrl: banner.linkUrl ?? "",
          startsAt: toBrasiliaInput(banner.startsAt),
          endsAt: toBrasiliaInput(banner.endsAt),
          active: banner.active,
          desktopImageUrl: banner.desktopImageUrl,
          mobileImageUrl: banner.mobileImageUrl,
        }}
        sizes={{ desktop: DESKTOP_SIZE, mobile: MOBILE_SIZE }}
      />
    </div>
  );
}
