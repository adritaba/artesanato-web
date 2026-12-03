import type { Metadata } from "next";
import Link from "next/link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Criar senha nova" };

type Props = { searchParams: Promise<{ token?: string }> };

// Aberta pelo link do e-mail de "esqueci minha senha". O token é conferido ao salvar.
export default async function ResetPasswordPage({ searchParams }: Props) {
  const { token } = await searchParams;

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="font-serif text-2xl text-clay-700">Criar senha nova</CardTitle>
          <CardDescription>Ao salvar, as sessões abertas desta conta são encerradas.</CardDescription>
        </CardHeader>
        <CardContent>
          {token ? (
            <ResetForm token={token} />
          ) : (
            <Alert variant="destructive">
              <AlertDescription>Link incompleto. Abra o link do e-mail de novo ou peça outro.</AlertDescription>
            </Alert>
          )}
        </CardContent>
        <CardFooter className="justify-between text-sm">
          <Link href="/admin/esqueci-senha" className="text-muted-foreground hover:underline">
            Pedir outro link
          </Link>
          <Link href="/admin/login" className="text-muted-foreground hover:underline">
            Login
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
