import type { Metadata } from "next";
import { Card, CardContent } from "@/components/ui/card";
import { MIN_PASSWORD } from "@/lib/admins";
import { requireAdmin } from "@/lib/auth";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Minha conta" };

export default async function AccountPage() {
  const { user } = await requireAdmin();

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="font-serif text-3xl">Minha conta</h1>
      <Card size="sm">
        <CardContent className="text-sm">
          <p className="font-medium">{user.name}</p>
          <p className="text-muted-foreground">{user.email}</p>
        </CardContent>
      </Card>
      <ChangePasswordForm minLength={MIN_PASSWORD} />
    </div>
  );
}
