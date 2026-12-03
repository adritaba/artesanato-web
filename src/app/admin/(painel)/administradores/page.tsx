import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { listAdmins, MIN_PASSWORD } from "@/lib/admins";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { NewAdminForm, RemoveAdminButton, SetPasswordButton } from "./admin-forms";

export const metadata: Metadata = { title: "Administradores" };

export default async function AdminsPage() {
  const { user: me } = await requireAdmin();
  const admins = await listAdmins();

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-serif text-3xl">Administradores</h1>
      <p className="text-sm text-muted-foreground">
        Todos têm acesso completo ao painel. Não há cadastro público: novas contas são criadas aqui.
      </p>

      <Card className="py-0">
        <CardContent className="px-0">
          <ul className="divide-y text-sm">
            {admins.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div>
                  <p className="font-medium">
                    {a.name} {a.id === me.id && <span className="text-xs text-muted-foreground">(você)</span>}
                  </p>
                  <p className="text-muted-foreground">{a.email}</p>
                  <p className="text-xs text-muted-foreground">Desde {formatDateTime(a.createdAt)}</p>
                </div>
                {a.id === me.id ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href="/admin/conta">Trocar minha senha</Link>
                  </Button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <SetPasswordButton userId={a.id} name={a.name} minLength={MIN_PASSWORD} />
                    <RemoveAdminButton userId={a.id} name={a.name} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <NewAdminForm />
    </div>
  );
}
