import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { listProductImages } from "@/lib/product-cover";
import { centsToInput, getProductById } from "@/lib/products";
import { storageDriver } from "@/lib/storage";
import { ProductForm } from "../product-form";
import { ProductImagesManager } from "../product-images-manager";

export const metadata: Metadata = { title: "Editar produto" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ criado?: string }>;
};

export default async function EditProductPage({ params, searchParams }: Props) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const product = await getProductById(id);
  if (!product) notFound();
  const created = (await searchParams).criado === "1";
  const images = await listProductImages(product.id);

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-3xl">{product.name}</h1>
        {product.active && (
          <Button asChild variant="outline">
            <Link href={`/produtos/${product.slug}`} target="_blank">
              Ver na loja
            </Link>
          </Button>
        )}
      </div>
      {created && (
        <Alert>
          <AlertDescription>Produto cadastrado. Agora envie as fotos abaixo.</AlertDescription>
        </Alert>
      )}
      <ProductForm
        initial={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          description: product.description,
          price: centsToInput(product.priceCents),
          stock: product.stock,
          active: product.active,
          weightGrams: product.weightGrams,
          lengthCm: product.lengthCm,
          widthCm: product.widthCm,
          heightCm: product.heightCm,
        }}
      />
      <ProductImagesManager
        productId={product.id}
        productName={product.name}
        images={images}
        uploadsEnabled={storageDriver() !== null}
      />
    </div>
  );
}
