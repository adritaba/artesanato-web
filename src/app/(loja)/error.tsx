"use client";

import { ErrorContent } from "@/components/error-content";

// Erro numa página da loja: mantém cabeçalho e rodapé.
export default function StoreError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorContent error={error} retry={retry} />;
}
