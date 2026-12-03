import Link from "next/link";
import { MascotMessage } from "@/components/mascot";
import { Button } from "@/components/ui/button";

/** Conteúdo das páginas 404 (raiz e loja). */
export function NotFoundContent() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-6 py-12 text-center">
      <MascotMessage mood="sad" mascotClassName="w-32">
        <p className="font-serif text-xl">Página não encontrada</p>
        <p className="text-muted-foreground">Procurei com os oito tentáculos e não achei nada por aqui.</p>
      </MascotMessage>
      <Button asChild size="lg">
        <Link href="/">Ver as peças</Link>
      </Button>
    </div>
  );
}
