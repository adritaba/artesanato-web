import { Barcode, CreditCard, QrCode, ShieldCheck, Truck } from "lucide-react";
import { cn } from "@/lib/utils";

const METHODS = [
  { icon: QrCode, label: "Pix" },
  { icon: CreditCard, label: "Cartão de crédito" },
  { icon: Barcode, label: "Boleto" },
];

/**
 * Selos de confiança: formas de pagamento e "Pagamento seguro via Mercado Pago".
 * `compact` para perto do botão de compra; o padrão é para o rodapé.
 */
export function TrustBadges({ compact = false, className }: { compact?: boolean; className?: string }) {
  if (compact) {
    return (
      <ul className={cn("space-y-1.5 text-sm text-muted-foreground", className)} aria-label="Compra segura">
        <li className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-green-700" aria-hidden />
          Pagamento seguro via Mercado Pago
        </li>
        <li className="flex items-center gap-2">
          <span className="flex gap-1" aria-hidden>
            {METHODS.map(({ icon: Icon, label }) => (
              <Icon key={label} className="size-4" />
            ))}
          </span>
          Pix, cartão de crédito ou boleto
        </li>
        <li className="flex items-center gap-2">
          <Truck className="size-4" aria-hidden />
          Envio para todo o Brasil, com rastreio
        </li>
      </ul>
    );
  }

  return (
    <div className={cn("flex flex-col items-center gap-3", className)}>
      <ul className="flex flex-wrap justify-center gap-2" aria-label="Formas de pagamento">
        {METHODS.map(({ icon: Icon, label }) => (
          <li key={label} className="flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 text-xs text-foreground/80">
            <Icon className="size-4" aria-hidden />
            {label}
          </li>
        ))}
      </ul>
      <p className="max-w-md text-xs">
        <ShieldCheck className="mr-1 inline size-4 align-text-bottom text-green-700" aria-hidden />
        Pagamento processado com segurança pelo Mercado Pago. Não guardamos dados de cartão.
      </p>
    </div>
  );
}
