import type { Metadata } from "next";
import { listAdmins } from "@/lib/admins";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { NewAdminForm, RemoveAdminButton } from "./admin-forms";

export const metadata: Metadata = { title: "Administradores" };

export default async function AdminsPage() {
  const { user: me } = await requireAdmin();
  const admins = await listAdmins();

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-serif text-3xl">Administradores</h1>
      <p className="text-sm text-ink/70">
        Todos têm acesso completo ao painel. Não há cadastro público: novas contas são criadas aqui.
      </p>

      <ul className="divide-y divide-sand-200 rounded-lg border border-sand-200 bg-white text-sm">
        {admins.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div>
              <p className="font-medium">
                {a.name} {a.id === me.id && <span className="text-xs text-ink/60">(você)</span>}
              </p>
              <p className="text-ink/70">{a.email}</p>
              <p className="text-xs text-ink/60">Desde {formatDateTime(a.createdAt)}</p>
            </div>
            {a.id !== me.id && <RemoveAdminButton userId={a.id} name={a.name} />}
          </li>
        ))}
      </ul>

      <NewAdminForm />
    </div>
  );
}
