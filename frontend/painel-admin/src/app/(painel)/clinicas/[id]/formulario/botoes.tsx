"use client";

import { useContext, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Database, Send, Trash2, Undo2 } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import { acaoApagarFormulario, acaoEnviarFormulario, acaoRespostasParaBase } from "./acoes";

/** Botões do formulário: enviar/recolher, apagar, copiar as respostas e mandar para a base da IA. */
export function BotoesFormulario({
  clinicaId,
  enviado,
  temRespostas,
  texto,
}: {
  clinicaId: string;
  enviado: boolean;
  temRespostas: boolean;
  texto: string;
}) {
  const router = useRouter();
  const somenteLeitura = useContext(SomenteLeitura);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [ocupado, comecar] = useTransition();
  const fazer = (fn: () => Promise<string | null>, ok: string) =>
    comecar(async () => {
      const erro = await fn();
      setAviso(erro ? { ok: false, t: erro } : { ok: true, t: ok });
      if (!erro) router.refresh();
    });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {enviado ? (
          <button type="button" className="botao botao-secundario" disabled={ocupado || somenteLeitura} onClick={() => fazer(() => acaoEnviarFormulario(clinicaId, false), "Recolhido: o cliente não vê mais o formulário (as respostas ficam guardadas).")}>
            <Undo2 className="size-4" aria-hidden /> Recolher do cliente
          </button>
        ) : (
          <button type="button" className="botao botao-primario" disabled={ocupado || somenteLeitura} onClick={() => fazer(() => acaoEnviarFormulario(clinicaId, true), "Enviado! Aparece na aba Formulário do painel do cliente.")}>
            <Send className="size-4" aria-hidden /> Enviar para o cliente
          </button>
        )}
        {temRespostas && (
          <>
            <button
              type="button"
              className="botao botao-secundario"
              onClick={() => navigator.clipboard.writeText(texto).then(() => setAviso({ ok: true, t: "Respostas copiadas." }))}
            >
              <Copy className="size-4" aria-hidden /> Copiar respostas
            </button>
            <button type="button" className="botao botao-secundario" disabled={ocupado || somenteLeitura} onClick={() => fazer(() => acaoRespostasParaBase(clinicaId), "Pronto: as respostas entraram na Base de dados da IA deste cliente.")}>
              <Database className="size-4" aria-hidden /> Mandar para a Base de dados da IA
            </button>
          </>
        )}
        <button
          type="button"
          className="botao botao-discreto ml-auto"
          disabled={ocupado || somenteLeitura}
          onClick={() => window.confirm("Apagar o formulário inteiro, com as respostas do cliente?") && fazer(() => acaoApagarFormulario(clinicaId), "Formulário apagado.")}
        >
          <Trash2 className="size-4" aria-hidden /> Apagar formulário
        </button>
      </div>
      {aviso && <p className={`rounded-xl px-3 py-2 text-sm font-bold ${aviso.ok ? "bg-ok/15 text-ok" : "bg-falha/15 text-falha"}`}>{aviso.t}</p>}
    </div>
  );
}
