import { Hand, Heart, Package, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MascotMessage } from "@/components/mascot";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Sobre o ateliê",
  description: "Quem faz as peças, como elas nascem e como cuidamos de cada encomenda.",
};

// PERSONALIZAR: este texto é genérico de propósito. Troque pela história de quem faz as peças
// (nome, cidade, desde quando, técnicas, inspirações) e, se puder, inclua fotos do processo.
const VALUES = [
  {
    icon: Hand,
    title: "Feito à mão, do começo ao fim",
    text: "Cada peça é criada pessoalmente, sem produção em série. Pequenas variações de cor e forma são a marca do trabalho manual.",
  },
  {
    icon: Sparkles,
    title: "Quase sempre única",
    text: "A maioria das peças existe em um exemplar só. Quando ela é vendida, sai da vitrine, e a próxima nunca é exatamente igual.",
  },
  {
    icon: Heart,
    title: "Materiais escolhidos com cuidado",
    text: "Fios, tecidos, sementes e outros materiais são escolhidos pensando em beleza, durabilidade e conforto no uso.",
  },
  {
    icon: Package,
    title: "Embalada com carinho",
    text: "Depois do pagamento, a peça é preparada, embalada para viajar com segurança e enviada com código de rastreio.",
  },
];

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-10 leading-relaxed">
      <header className="space-y-3">
        <h1 className="font-serif text-4xl">Sobre o ateliê</h1>
        <p className="text-lg text-foreground/80">
          Um pequeno ateliê de artesanato, onde cada peça nasce devagar, ponto a ponto, nas mãos de quem faz.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Como as peças nascem</h2>
        <p>
          Tudo começa com uma ideia, um rascunho e a escolha dos materiais. Depois vêm as horas de trabalho manual,
          com atenção a cada detalhe. Por isso não existem duas peças iguais: cada uma carrega o tempo e o cuidado de
          quem a fez.
        </p>
        <p>
          Ao comprar aqui, você apoia diretamente quem cria, sem intermediários, e leva para casa algo que não se
          encontra em loja nenhuma.
        </p>
      </section>

      <section aria-labelledby="valores" className="space-y-4">
        <h2 id="valores" className="font-serif text-2xl">
          O que você pode esperar
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {VALUES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="space-y-2 rounded-xl border bg-card p-5">
              <Icon className="size-5 text-clay-700" aria-hidden />
              <h3 className="font-medium">{title}</h3>
              <p className="text-sm text-foreground/80">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <MascotMessage pose="wave" mood="happy">
        <p className="font-medium">Gostou do que viu?</p>
        <p className="text-muted-foreground">Dá uma olhada nas peças disponíveis. Quando acaba, acabou!</p>
      </MascotMessage>

      <Button asChild size="lg">
        <Link href="/">Ver as peças</Link>
      </Button>
    </article>
  );
}
