"use client";

import { useActionState } from "react";
import { Aviso, Botao, Campo } from "@/components/ui";
import { entrar, type EstadoEntrar } from "./acoes";

export function FormularioEntrar() {
  const [estado, acao, enviando] = useActionState<EstadoEntrar, FormData>(entrar, {});
  return (
    <form action={acao} className="space-y-4">
      <Campo rotulo="E-mail" name="email" type="email" autoComplete="username" required autoFocus />
      <Campo rotulo="Senha" name="senha" type="password" autoComplete="current-password" required />
      {estado.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      <Botao type="submit" className="w-full" disabled={enviando}>
        {enviando ? "Entrando…" : "Entrar"}
      </Botao>
    </form>
  );
}
