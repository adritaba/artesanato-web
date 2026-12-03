import type { Metadata } from "next";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireAdmin } from "@/lib/auth";
import { DESKTOP_SIZE, MOBILE_SIZE } from "@/lib/banners";
import { storageDriver } from "@/lib/storage";
import { BannerForm } from "../banner-form";

export const metadata: Metadata = { title: "Novo banner" };

export default async function NewBannerPage() {
  await requireAdmin();

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="font-serif text-3xl">Novo banner</h1>
      {storageDriver() === null && (
        <Alert variant="destructive">
          <AlertDescription>
            Upload desligado: defina STORAGE_DRIVER para habilitar o armazenamento de imagens neste ambiente.
          </AlertDescription>
        </Alert>
      )}
      <BannerForm
        initial={{ altText: "", linkUrl: "", startsAt: "", endsAt: "", active: true }}
        sizes={{ desktop: DESKTOP_SIZE, mobile: MOBILE_SIZE }}
      />
    </div>
  );
}
