import type { Metadata } from "next";
import { NotFoundContent } from "@/components/not-found-content";

export const metadata: Metadata = { title: "Página não encontrada" };

// Endereços que não existem em nenhuma rota (fora da moldura da loja).
export default function NotFound() {
  return (
    <main className="flex-1 px-4">
      <NotFoundContent />
    </main>
  );
}
