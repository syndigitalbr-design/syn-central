"use client";

import { useActionState } from "react";
import { Aviso, Botao, Campo } from "@/components/ui";
import { entrar, type EstadoEntrar } from "./acoes";

export function FormularioEntrar() {
  const [estado, acao, enviando] = useActionState<EstadoEntrar, FormData>(entrar, { etapa: "senha" });

  if (estado.etapa === "senha") {
    return (
      <form action={acao} className="space-y-4">
        <input type="hidden" name="etapa" value="senha" />
        <Campo rotulo="E-mail" name="email" type="email" autoComplete="username" required autoFocus />
        <Campo rotulo="Senha" name="senha" type="password" autoComplete="current-password" required />
        {estado.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
        <Botao type="submit" className="w-full" disabled={enviando}>
          {enviando ? "Conferindo…" : "Continuar"}
        </Botao>
      </form>
    );
  }

  return (
    <form action={acao} className="space-y-4">
      <input type="hidden" name="etapa" value="codigo" />
      <p className="text-sm text-tinta-suave">
        Abra o app autenticador no celular e digite o código de 6 dígitos da SYN.
      </p>
      <Campo
        rotulo="Código"
        name="codigo"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        required
        autoFocus
        className="[&_input]:text-center [&_input]:text-2xl [&_input]:tracking-[0.4em]"
      />
      {estado.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      <Botao type="submit" className="w-full" disabled={enviando}>
        {enviando ? "Conferindo…" : "Entrar"}
      </Botao>
    </form>
  );
}
