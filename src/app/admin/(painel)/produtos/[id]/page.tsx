import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { listProductImages } from "@/lib/product-cover";
import { centsToInput, getProductById } from "@/lib/products";
import { storageDriver } from "@/lib/storage";
import { listStockAlerts } from "@/lib/stock-alerts";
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
  const [images, alerts] = await Promise.all([listProductImages(product.id), listStockAlerts(product.id)]);
  const waiting = alerts.filter((a) => !a.notifiedAt).length;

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
      {alerts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Avise-me quando chegar</CardTitle>
            <CardDescription>
              {waiting === 1 ? "1 pessoa aguarda" : `${waiting} pessoas aguardam`} esta peça. Quando o estoque passar de 0
              (salvando aqui ou com um pedido cancelado), cada uma recebe um único e-mail.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {alerts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{a.email}</span>
                  {a.notifiedAt ? (
                    <Badge variant="outline">Avisado em {formatDateTime(a.notifiedAt)}</Badge>
                  ) : (
                    <Badge variant="secondary">Aguardando desde {formatDateTime(a.createdAt)}</Badge>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
