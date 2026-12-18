"use client";

import { createContext, useActionState, useContext, useRef, useState, type ReactNode } from "react";
import { PerguntaNaLinha } from "./pergunta-na-linha";
import { Aviso, Botao } from "./ui";
import { useRascunho } from "./rascunho";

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
  manterCampos,
  semRascunho,
  rascunhoId,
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
  /**
   * Não limpar os campos depois de salvar (04/12/2026, "marco a caixinha, salva, mas ela some"). O React
   * limpa o formulário depois de cada envio; nos editores em que a tela controla as caixinhas, isso
   * deixava tudo desmarcado na aparência, mesmo salvo certo.
   */
  manterCampos?: boolean;
  /** Não guardar rascunho do que foi digitado (o padrão é guardar até salvar). */
  semRascunho?: boolean;
  /**
   * Identidade fixa do rascunho (10/12/2026). Sem ela, o rascunho é achado pela POSIÇÃO do formulário
   * na tela; em listas que crescem (ex.: subnichos), criar um item novo mudava as posições e o texto de
   * um formulário aparecia em outro. Use o id do item (ex.: `sub:<id>`).
   */
  rascunhoId?: string;
}) {
  const [r, enviar, enviando] = useActionState(acao, null);
  const [abertoEm] = useState(versao);
  const [perguntando, setPerguntando] = useState(false);
  const somenteLeitura = useContext(SomenteLeitura);
  const ref = useRef<HTMLFormElement>(null);
  const rascunho = useRascunho(ref, r?.ok ? r : null, semRascunho || somenteLeitura);
  const rotulo = somenteLeitura ? `${textoBotao} (só leitura)` : enviando ? textoEnviando : textoBotao;
  return (
    <form
      ref={ref}
      action={enviar}
      data-rascunho={rascunhoId}
      onInput={rascunho.guardar}
      onChange={rascunho.guardar}
      className={className}
      onReset={manterCampos ? (e) => e.preventDefault() : undefined}
      onSubmit={(e) => {
        if (somenteLeitura) return e.preventDefault();
        // ação perigosa: primeiro pergunta na própria tela (sem janela do navegador)
        if (confirmar && !perguntando) {
          e.preventDefault();
          return setPerguntando(true);
        }
        setPerguntando(false);
      }}
    >
      {abertoEm !== undefined && <input type="hidden" name="_aberto_em" value={abertoEm} />}
      {rascunho.recuperado && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-atencao bg-atencao/10 px-3 py-1.5 text-xs">
          <b>Rascunho recuperado:</b> o que você tinha digitado e ainda não salvou voltou para os campos.
          <button type="button" onClick={rascunho.descartar} className="font-bold underline">
            Descartar
          </button>
        </p>
      )}
      {rascunho.substituido && !rascunho.recuperado && (
        <p className="rounded-xl border-2 border-dashed border-atencao bg-atencao/10 px-3 py-1.5 text-xs">
          <b>Alguém salvou este formulário</b> depois do que você tinha marcado e não salvou. A tela mostra o que está salvo agora.
        </p>
      )}
      {children}
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
      {perguntando && confirmar ? (
        <PerguntaNaLinha
          pergunta={confirmar}
          aoCancelar={() => setPerguntando(false)}
          sim={
            <Botao type="submit" variante={variante === "perigo" ? "perigo" : "primario"} disabled={enviando} className="px-3 py-1 text-sm">
              Sim, {textoBotao.charAt(0).toLowerCase() + textoBotao.slice(1)}
            </Botao>
          }
        />
      ) : (
        <Botao type="submit" variante={variante} disabled={enviando || somenteLeitura} title={somenteLeitura ? "Seu acesso é só leitura" : undefined}>
          {rotulo}
        </Botao>
      )}
    </form>
  );
}
