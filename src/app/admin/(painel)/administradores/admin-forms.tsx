"use client";

import { useActionState, useRef } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordField } from "@/components/password-input";
import { MIN_PASSWORD } from "@/lib/password-policy";
import {
  addAdmin,
  removeAdmin,
  setPasswordForAdmin,
  type NewAdminState,
  type RemoveAdminState,
  type SetPasswordState,
} from "./actions";

export function NewAdminForm() {
  const [state, formAction, pending] = useActionState<NewAdminState, FormData>(addAdmin, {});
  const fe = state.fieldErrors;

  return (
    <Card>
      {/* key: limpa os campos depois de criar com sucesso */}
      <form key={state.created} action={formAction}>
        <CardHeader>
          <CardTitle>Novo administrador</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="admin-name">Nome</Label>
              <Input id="admin-name" name="name" required aria-invalid={!!fe?.name} />
              {fe?.name && <p className="text-sm text-destructive">{fe.name[0]}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-email">E-mail</Label>
              <Input id="admin-email" name="email" type="email" required aria-invalid={!!fe?.email} />
              {fe?.email && <p className="text-sm text-destructive">{fe.email[0]}</p>}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-password">Senha inicial (mínimo {MIN_PASSWORD} caracteres)</Label>
            <Input
              id="admin-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={MIN_PASSWORD}
              required
              aria-invalid={!!fe?.password}
            />
            {fe?.password && <p className="text-sm text-destructive">{fe.password[0]}</p>}
            <p className="text-xs text-muted-foreground">Passe a senha à pessoa por um canal seguro.</p>
          </div>
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          {state.created && (
            <Alert>
              <AlertDescription>{state.created} já pode entrar no painel.</AlertDescription>
            </Alert>
          )}
        </CardContent>
        <CardFooter className="mt-4">
          <Button type="submit" disabled={pending}>
            {pending ? "Criando…" : "Criar administrador"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

export function RemoveAdminButton({ userId, name }: { userId: string; name: string }) {
  const [state, formAction, pending] = useActionState<RemoveAdminState, FormData>(removeAdmin, {});
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form ref={formRef} action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      {state.error && <span className="text-xs text-destructive">{state.error}</span>}
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="destructive" size="sm" disabled={pending}>
            Remover
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover {name}?</AlertDialogTitle>
            <AlertDialogDescription>
              A pessoa perde o acesso ao painel imediatamente e as sessões abertas são encerradas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => formRef.current?.requestSubmit()}>
              Remover acesso
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

export function SetPasswordButton({ userId, name, minLength }: { userId: string; name: string; minLength: number }) {
  const [state, formAction, pending] = useActionState<SetPasswordState, FormData>(setPasswordForAdmin, {});
  const fe = state.fieldErrors;
  const failed = !!(state.error || fe);

  return (
    <div className="flex items-center gap-2">
      {state.savedFor && !failed && <span className="text-xs text-green-800">Senha redefinida.</span>}
      {/* key: depois de salvar, o diálogo é recriado fechado e com os campos limpos */}
      <AlertDialog key={state.at} defaultOpen={failed}>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="outline" size="sm">
            Redefinir senha
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <form action={formAction} className="space-y-4">
            <input type="hidden" name="userId" value={userId} />
            <AlertDialogHeader>
              <AlertDialogTitle>Nova senha para {name}</AlertDialogTitle>
              <AlertDialogDescription>
                As sessões abertas dessa pessoa são encerradas. Passe a senha nova por um canal seguro e peça que ela a
                troque em &quot;Minha conta&quot;.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <PasswordField
              id={`set-password-${userId}`}
              name="password"
              label="Nova senha"
              minLength={minLength}
              hint={`Mínimo de ${minLength} caracteres.`}
              error={fe?.password?.[0]}
            />
            <PasswordField id={`set-confirm-${userId}`} name="confirm" label="Repita a senha" error={fe?.confirm?.[0]} />
            {state.error && (
              <Alert variant="destructive">
                <AlertDescription>{state.error}</AlertDescription>
              </Alert>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel type="button">Voltar</AlertDialogCancel>
              <Button type="submit" disabled={pending}>
                {pending ? "Salvando…" : "Definir senha"}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
