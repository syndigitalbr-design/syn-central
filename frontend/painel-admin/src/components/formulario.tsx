"use client";

import { useActionState, type ReactNode } from "react";
import { Aviso, Botao } from "./ui";

export type Resultado = { ok?: string; erro?: string } | null;
export type AcaoFormulario = (anterior: Resultado, form: FormData) => Promise<Resultado>;

/** Formulário que chama uma ação no servidor e mostra o resultado embaixo. */
export function Formulario({
  acao,
  textoBotao,
  textoEnviando = "Salvando…",
  variante = "primario",
  children,
  className = "space-y-4",
  confirmar,
}: {
  acao: AcaoFormulario;
  textoBotao: string;
  textoEnviando?: string;
  variante?: "primario" | "secundario" | "perigo" | "discreto";
  children?: ReactNode;
  className?: string;
  /** Pergunta antes de enviar (para ações perigosas). */
  confirmar?: string;
}) {
  const [r, enviar, enviando] = useActionState(acao, null);
  return (
    <form
      action={enviar}
      className={className}
      onSubmit={(e) => {
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
    >
      {children}
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
      <Botao type="submit" variante={variante} disabled={enviando}>
        {enviando ? textoEnviando : textoBotao}
      </Botao>
    </form>
  );
}
