"use client";

import { useContext, useState, useTransition } from "react";
import { CheckCircle2, FlaskConical, XCircle } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import type { ResultadoBateria } from "@/lib/bateria-ia";

/**
 * Bateria de testes da IA (03/12/2026): um botão roda 10 mensagens difíceis na IA de verdade e mostra
 * o que passou e o que falhou, com a resposta e o motivo. Leva uns 20 a 40 segundos.
 */
export function BateriaIa({
  rodar,
}: {
  rodar: () => Promise<ResultadoBateria>;
}) {
  const [r, setR] = useState<ResultadoBateria | null>(null);
  const [rodando, comecar] = useTransition();
  const somenteLeitura = useContext(SomenteLeitura);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={rodando || somenteLeitura}
          onClick={() => comecar(async () => setR(await rodar()))}
          className="botao botao-primario inline-flex items-center gap-2"
        >
          <FlaskConical aria-hidden className="size-4" />
          {rodando
            ? "Rodando os 10 testes… (até 40 s)"
            : "Rodar a bateria de testes"}
        </button>
        {r?.ok && (
          <p
            className={`font-titulo text-lg font-extrabold ${r.passou === r.total ? "text-ok" : "text-falha"}`}
          >
            {r.passou} de {r.total} passaram
            <span className="ml-2 text-xs font-bold text-tinta-suave">
              {r.tokens.toLocaleString("pt-BR")} tokens · ≈ US${" "}
              {r.custoUsd.toFixed(4).replace(".", ",")}
            </span>
          </p>
        )}
      </div>
      {r && !r.ok && (
        <p className="rounded-xl border-2 border-falha bg-falha/10 p-3 text-sm font-bold">
          {r.erro}
        </p>
      )}
      {r?.ok && (
        <ul className="grid gap-2 lg:grid-cols-2">
          {r.resultados.map((x) => (
            <li
              key={x.id}
              className={`rounded-xl border-2 p-3 text-sm ${x.passou ? "border-linha" : "border-falha bg-falha/5"}`}
            >
              <p className="flex items-center gap-2 font-bold">
                {x.passou ? (
                  <CheckCircle2
                    aria-hidden
                    className="size-4 shrink-0 text-ok"
                  />
                ) : (
                  <XCircle aria-hidden className="size-4 shrink-0 text-falha" />
                )}
                {x.titulo}
              </p>
              <p className="mt-1 text-xs text-tinta-suave">
                <b>Contato:</b> {x.mensagem}
              </p>
              <p className="mt-1 line-clamp-4 text-xs whitespace-pre-line">
                <b>IA:</b> {x.resposta || "(vazia)"}
              </p>
              <p
                className={`mt-1 text-xs font-bold ${x.passou ? "text-tinta-suave" : "text-falha"}`}
              >
                {x.motivo}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
