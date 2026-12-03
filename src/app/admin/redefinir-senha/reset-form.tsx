"use client";

import { useActionState } from "react";
import { PasswordField } from "@/components/password-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { MIN_PASSWORD } from "@/lib/password-policy";
import { resetPassword, type ResetState } from "../esqueci-senha/actions";

export function ResetForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState<ResetState, FormData>(resetPassword, {});
  const fe = state.fieldErrors;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <PasswordField
        id="password"
        name="password"
        label="Nova senha"
        minLength={MIN_PASSWORD}
        hint={`Mínimo de ${MIN_PASSWORD} caracteres.`}
        error={fe?.password?.[0]}
      />
      <PasswordField id="confirm" name="confirm" label="Repita a nova senha" error={fe?.confirm?.[0]} />
      {state.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? "Salvando…" : "Salvar senha nova"}
      </Button>
    </form>
  );
}
