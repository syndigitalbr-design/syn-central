"use client";

import { createContext, useActionState, useContext, useState, type ReactNode } from "react";
import { Aviso, Botao } from "./ui";

export type Resultado = { ok?: string; erro?: string } | null;
export type AcaoFormulario = (anterior: Resultado, form: FormData) => Promise<Resultado>;

/**
 * Acesso "só leitura" (item K da lista A–L): o layout liga isto para quem só pode ver. Os
 * formulários continuam aparecendo, mas o botão fica desligado. O servidor também recusa.
 */
export const SomenteLeitura = createContext(false);

export function ProvedorSomenteLeitura({ ligado, children }: { ligado: boolean; children: ReactNode }) {
  return <SomenteLeitura.Provider value={ligado}>{children}</SomenteLeitura.Provider>;
}

/** Formulário que chama uma ação no servidor e mostra o resultado embaixo. */
export function Formulario({
  acao,
  textoBotao,
  textoEnviando = "Salvando…",
  variante = "primario",
  children,
  className = "space-y-4",
  confirmar,
  versao,
}: {
  acao: AcaoFormulario;
  textoBotao: string;
  textoEnviando?: string;
  variante?: "primario" | "secundario" | "perigo" | "discreto";
  children?: ReactNode;
  className?: string;
  /** Pergunta antes de enviar (para ações perigosas). */
  confirmar?: string;
  /**
   * Hora (ms, do servidor) em que a tela foi aberta: vai junto ao salvar, para o aviso de edição
   * simultânea. Fica fixa enquanto o formulário estiver aberto (a tela se atualiza sozinha, mas
   * o que a pessoa está editando continua sendo o que ela abriu).
   */
  versao?: number;
}) {
  const [r, enviar, enviando] = useActionState(acao, null);
  const [abertoEm] = useState(versao);
  const somenteLeitura = useContext(SomenteLeitura);
  return (
    <form
      action={enviar}
      className={className}
      onSubmit={(e) => {
        if (somenteLeitura) return e.preventDefault();
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
    >
      {abertoEm !== undefined && <input type="hidden" name="_aberto_em" value={abertoEm} />}
      {children}
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
      <Botao type="submit" variante={variante} disabled={enviando || somenteLeitura} title={somenteLeitura ? "Seu acesso é só leitura" : undefined}>
        {somenteLeitura ? `${textoBotao} (só leitura)` : enviando ? textoEnviando : textoBotao}
      </Botao>
    </form>
  );
}
