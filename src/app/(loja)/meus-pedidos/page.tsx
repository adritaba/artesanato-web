import type { Metadata } from "next";
import { EmailListForm, FindOrderForm } from "./lookup-forms";

export const metadata: Metadata = { title: "Meus pedidos", robots: { index: false } };

export default function MyOrdersPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-1">
        <h1 className="font-serif text-3xl">Meus pedidos</h1>
        <p className="text-muted-foreground">
          Acompanhe o status e o rastreio da entrega. Não precisa de cadastro nem senha.
        </p>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <FindOrderForm />
        <EmailListForm />
      </div>
    </div>
  );
}
