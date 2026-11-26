"use client";

import { useActionState } from "react";
import { entrarNoPainelCliente } from "./acoes";

export function FormularioEntrarCliente() {
  const [estado, enviar, indo] = useActionState(entrarNoPainelCliente, null);
  const campo = "mt-1 w-full rounded-2xl border border-p-linha bg-white px-4 py-3 text-base outline-none transition focus:border-p-marca focus:ring-4 focus:ring-p-marca-suave";
  return (
    <form action={enviar} className="space-y-4">
      <label className="block text-sm font-semibold">
        E-mail
        <input name="email" type="email" required autoComplete="email" className={campo} />
      </label>
      <label className="block text-sm font-semibold">
        Senha
        <input name="senha" type="password" required autoComplete="current-password" className={campo} />
      </label>
      {estado?.erro && <p className="rounded-2xl bg-p-alerta/10 px-4 py-3 text-sm font-semibold text-p-alerta">{estado.erro}</p>}
      <button type="submit" disabled={indo} className="w-full rounded-2xl bg-p-marca px-4 py-3.5 text-base font-bold text-white transition hover:brightness-110 disabled:opacity-60">
        {indo ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
