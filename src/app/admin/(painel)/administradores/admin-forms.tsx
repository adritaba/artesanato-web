"use client";

import { useActionState } from "react";
import { addAdmin, removeAdmin, type NewAdminState, type RemoveAdminState } from "./actions";

export function NewAdminForm() {
  const [state, formAction, pending] = useActionState<NewAdminState, FormData>(addAdmin, {});
  const fe = state.fieldErrors;

  return (
    // key: limpa os campos depois de criar com sucesso
    <form key={state.created} action={formAction} className="space-y-4 rounded-lg border border-sand-200 bg-white p-5">
      <h2 className="font-medium">Novo administrador</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1 text-sm">
          <span>Nome</span>
          <input name="name" required className="input" aria-invalid={!!fe?.name} />
          {fe?.name && <span className="text-red-700">{fe.name[0]}</span>}
        </label>
        <label className="block space-y-1 text-sm">
          <span>E-mail</span>
          <input name="email" type="email" required className="input" aria-invalid={!!fe?.email} />
          {fe?.email && <span className="text-red-700">{fe.email[0]}</span>}
        </label>
      </div>
      <label className="block space-y-1 text-sm">
        <span>Senha inicial (mínimo 10 caracteres)</span>
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          className="input"
          aria-invalid={!!fe?.password}
        />
        {fe?.password && <span className="text-red-700">{fe.password[0]}</span>}
        <span className="block text-xs text-ink/60">Passe a senha à pessoa por um canal seguro.</span>
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.created && (
        <p role="status" className="text-sm text-green-800">
          {state.created} já pode entrar no painel.
        </p>
      )}
      <button type="submit" className="btn" disabled={pending}>
        {pending ? "Criando…" : "Criar administrador"}
      </button>
    </form>
  );
}

export function RemoveAdminButton({ userId, name }: { userId: string; name: string }) {
  const [state, formAction, pending] = useActionState<RemoveAdminState, FormData>(removeAdmin, {});

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!confirm(`Remover o acesso de ${name}?`)) e.preventDefault();
      }}
      className="flex items-center gap-2"
    >
      <input type="hidden" name="userId" value={userId} />
      {state.error && <span className="text-xs text-red-700">{state.error}</span>}
      <button type="submit" className="btn-ghost text-red-700" disabled={pending}>
        Remover
      </button>
    </form>
  );
}
