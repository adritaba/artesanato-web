import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { getAdminSession } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

type Props = { searchParams: Promise<{ senha?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  if (await getAdminSession()) redirect("/admin");
  const passwordReset = (await searchParams).senha === "redefinida";

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="font-serif text-2xl text-clay-700">Ateliê</CardTitle>
          <CardDescription>Painel de administração</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {passwordReset && (
            <Alert>
              <AlertDescription>Senha redefinida. Entre com a senha nova.</AlertDescription>
            </Alert>
          )}
          <LoginForm />
        </CardContent>
        <CardFooter>
          <Link href="/admin/esqueci-senha" className="text-sm text-muted-foreground hover:underline">
            Esqueci minha senha
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
