"use client";

import Link from "next/link";
import { MascotMessage } from "@/components/mascot";
import { Button } from "@/components/ui/button";
import { useReportClientError } from "./error-reporter";

/** Conteúdo das páginas de erro: mascote triste, tentar de novo e voltar ao início. */
export function ErrorContent({ error, retry, homeHref = "/" }: { error: unknown; retry: () => void; homeHref?: string }) {
  useReportClientError(error);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-6 py-12 text-center">
      <MascotMessage mood="sad" mascotClassName="w-32">
        <p className="font-serif text-xl">Algo deu errado</p>
        <p className="text-muted-foreground">Enrolei os tentáculos por aqui. Já registramos o problema; tente de novo.</p>
        {digest && <p className="mt-1 text-xs text-muted-foreground">Código: {digest}</p>}
      </MascotMessage>
      <div className="flex gap-3">
        <Button size="lg" onClick={() => retry()}>
          Tentar de novo
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href={homeHref}>Voltar ao início</Link>
        </Button>
      </div>
    </div>
  );
}
