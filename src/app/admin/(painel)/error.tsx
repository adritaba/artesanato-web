"use client";

import { ErrorContent } from "@/components/error-content";

// Erro numa página do painel: mantém o menu do painel.
export default function PanelError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorContent error={error} retry={retry} homeHref="/admin" />;
}
