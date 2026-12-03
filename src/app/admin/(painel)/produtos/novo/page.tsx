import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { DEFAULT_PACKAGE } from "@/lib/products";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NewProductPage() {
  await requireAdmin();

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="font-serif text-3xl">Novo produto</h1>
      <p className="text-sm text-muted-foreground">Depois de cadastrar, você poderá enviar as fotos.</p>
      <ProductForm
        initial={{ name: "", slug: "", description: "", price: "", stock: 1, active: true, ...DEFAULT_PACKAGE }}
      />
    </div>
  );
}
