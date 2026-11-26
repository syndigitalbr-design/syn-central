"use client";

import { useActionState } from "react";
import { entrarNoPainelCliente } from "./acoes";

export function FormularioEntrarCliente() {
  const [estado, enviar, indo] = useActionState(entrarNoPainelCliente, null);
  const campo = "mt-1 w-full rounded-2xl border border-linha bg-superficie px-4 py-3 text-base outline-none transition focus:border-acao focus:ring-4 focus:ring-acao/25";
  return (
    <form action={enviar} className="space-y-4">
      <label className="block text-sm font-semibold">
        E-mail ou login
        <input name="email" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false} className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Senha
        <input name="senha" type="password" required autoComplete="current-password" className={campo} />
      </label>
      {estado?.erro && <p className="rounded-2xl bg-falha/15 px-4 py-3 text-sm font-semibold text-falha">{estado.erro}</p>}
      <button type="submit" disabled={indo} className="w-full rounded-2xl bg-acao px-4 py-3.5 text-base font-bold text-acao-texto transition hover:brightness-110 disabled:opacity-60">
        {indo ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
