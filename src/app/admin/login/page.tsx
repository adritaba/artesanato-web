import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  if (await getAdminSession()) redirect("/admin");

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm space-y-6 rounded-lg border border-sand-200 bg-white p-6">
        <div>
          <p className="font-serif text-2xl text-clay-700">Ateliê</p>
          <h1 className="text-lg font-medium">Painel de administração</h1>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
