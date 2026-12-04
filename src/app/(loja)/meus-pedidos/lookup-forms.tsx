"use client";

import { CircleCheck, Loader2 } from "lucide-react";
import { useActionState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { emailOrderList, findOrder, type LookupState } from "./actions";

export function FindOrderForm() {
  const [state, action, pending] = useActionState<LookupState, FormData>(findOrder, {});
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tenho o número do pedido</CardTitle>
        <CardDescription>Ele aparece no assunto dos e-mails do pedido (ex.: “pedido e60b80a8”).</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="busca-email">E-mail usado na compra</Label>
            <Input id="busca-email" name="email" type="email" autoComplete="email" required className="h-9" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="busca-numero">Número do pedido</Label>
            <Input
              id="busca-numero"
              name="number"
              required
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="e60b80a8"
              className="h-9 font-mono"
            />
          </div>
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Ver pedido
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function EmailListForm() {
  const [state, action, pending] = useActionState<LookupState, FormData>(emailOrderList, {});
  return (
    <Card>
      <CardHeader>
        <CardTitle>Não sei o número</CardTitle>
        <CardDescription>Enviamos para o seu e-mail a lista dos seus pedidos, com o link de cada um.</CardDescription>
      </CardHeader>
      <CardContent>
        {state.message ? (
          <p role="status" className="flex items-start gap-2 text-sm">
            <CircleCheck className="mt-0.5 size-4 shrink-0 text-green-700" aria-hidden />
            {state.message}
          </p>
        ) : (
          <form action={action} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="lista-email">E-mail usado na compra</Label>
              <Input id="lista-email" name="email" type="email" autoComplete="email" required className="h-9" />
            </div>
            {state.error && (
              <Alert variant="destructive">
                <AlertDescription>{state.error}</AlertDescription>
              </Alert>
            )}
            <Button type="submit" variant="outline" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              Receber a lista por e-mail
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
