import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NewProductPage() {
  await requireAdmin();

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="font-serif text-3xl">Novo produto</h1>
      <ProductForm
        initial={{ name: "", slug: "", description: "", price: "", stock: 1, imageUrl: "", active: true }}
      />
    </div>
  );
}
