import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Esqueci minha senha" };

export default function ForgotPasswordPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="font-serif text-2xl text-clay-700">Esqueci minha senha</CardTitle>
          <CardDescription>Informe o seu e-mail de administrador para receber um link de redefinição.</CardDescription>
        </CardHeader>
        <CardContent>
          <ForgotForm />
        </CardContent>
        <CardFooter>
          <Link href="/admin/login" className="text-sm text-muted-foreground hover:underline">
            Voltar ao login
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
