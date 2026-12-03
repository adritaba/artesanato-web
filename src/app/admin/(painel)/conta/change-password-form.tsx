"use client";

import { useActionState } from "react";
import { PasswordField } from "@/components/password-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { changeOwnPassword, type ChangePasswordState } from "./actions";

export function ChangePasswordForm({ minLength }: { minLength: number }) {
  const [state, formAction, pending] = useActionState<ChangePasswordState, FormData>(changeOwnPassword, {});
  const fe = state.fieldErrors;

  return (
    <Card>
      {/* key: limpa os campos depois de trocar com sucesso */}
      <form key={state.at} action={formAction}>
        <CardHeader>
          <CardTitle>Trocar senha</CardTitle>
          <CardDescription>Ao trocar, as sessões abertas em outros aparelhos são encerradas.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <PasswordField
            id="currentPassword"
            name="currentPassword"
            label="Senha atual"
            autoComplete="current-password"
            error={fe?.currentPassword?.[0]}
          />
          <PasswordField
            id="password"
            name="password"
            label="Nova senha"
            minLength={minLength}
            hint={`Mínimo de ${minLength} caracteres.`}
            error={fe?.password?.[0]}
          />
          <PasswordField id="confirm" name="confirm" label="Repita a nova senha" error={fe?.confirm?.[0]} />
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          {state.saved && (
            <Alert>
              <AlertDescription>Senha trocada.</AlertDescription>
            </Alert>
          )}
        </CardContent>
        <CardFooter className="mt-4">
          <Button type="submit" disabled={pending}>
            {pending ? "Salvando…" : "Trocar senha"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
