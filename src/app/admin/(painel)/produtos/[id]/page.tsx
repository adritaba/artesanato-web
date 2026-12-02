import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { centsToInput, getProductById } from "@/lib/products";
import { ProductForm } from "../product-form";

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

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-3xl">{product.name}</h1>
        {product.active && (
          <Link href={`/produtos/${product.slug}`} target="_blank" className="btn-ghost">
            Ver na loja
          </Link>
        )}
      </div>
      {created && (
        <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">
          Produto cadastrado.
        </p>
      )}
      <ProductForm
        initial={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          description: product.description,
          price: centsToInput(product.priceCents),
          stock: product.stock,
          imageUrl: product.imageUrl ?? "",
          active: product.active,
        }}
      />
    </div>
  );
}
