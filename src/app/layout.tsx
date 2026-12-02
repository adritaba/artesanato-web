import type { Metadata } from "next";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: { default: "Ateliê — artesanato feito à mão", template: "%s | Ateliê" },
  description: "Peças artesanais únicas: cerâmica, tecelagem, madeira e bordado.",
};

// Moldura mínima. O visual da loja fica em (loja)/layout.tsx e o do painel em admin/.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={cn("font-sans", geist.variable)}>
      <body className="flex min-h-screen flex-col antialiased">{children}</body>
    </html>
  );
}
