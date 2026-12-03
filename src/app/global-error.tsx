"use client";

import "./globals.css";
import { ErrorContent } from "@/components/error-content";

// Erro no layout raiz: substitui a página inteira, por isso traz <html>, <body> e o CSS.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="pt-BR">
      <body className="flex min-h-screen flex-col bg-background font-sans text-foreground antialiased">
        <title>Algo deu errado | Ateliê</title>
        <main className="flex-1 px-4">
          <ErrorContent error={error} retry={retry} />
        </main>
      </body>
    </html>
  );
}
