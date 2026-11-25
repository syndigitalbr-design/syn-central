"use client";

import { useActionState, useContext, useEffect, useRef, useState } from "react";
import { SomenteLeitura, type AcaoFormulario } from "@/components/formulario";
import { Aviso } from "@/components/ui";

/** Cor do botão: cinza = não rolou, verde = respondeu, amarelo = reunião, vermelho = perdido/número ruim. */
const COR: Record<string, string> = {
  respondeu: "bg-secundaria/40",
  interessado: "bg-secundaria/40",
  pediu_retorno: "bg-secundaria/25",
  atendeu: "bg-secundaria/25",
  agendou: "bg-acao text-[#211d3a]",
  nao_interessado: "bg-falha/20",
  numero_invalido: "bg-falha/20",
};

/**
 * Resultado do contato na sessão de prospecção: escolhe o canal, clica no resultado e pronto
 * (atalhos 1 a 7). "Agendou" pede o dia e a hora antes.
 */
export function ResultadoSessao({
  acao,
  canais,
  canalInicial,
  resultados,
}: {
  acao: AcaoFormulario;
  canais: [string, string][];
  canalInicial: string;
  /** canal → [valor, nome] dos resultados que fazem sentido nele */
  resultados: Record<string, [string, string][]>;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [r, enviar, indo] = useActionState(acao, null);
  const [canal, setCanal] = useState(canalInicial);
  const [agendar, setAgendar] = useState<"" | "agendou" | "pediu_retorno">("");
  const RESULTADOS = resultados[canal] ?? [];
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (alvo.closest("input, textarea, select") || e.ctrlKey || e.metaKey || e.altKey) return;
      const i = Number(e.key) - 1;
      const botoes = form.current?.querySelectorAll<HTMLButtonElement>("button[name=resultado]");
      if (botoes && i >= 0 && i < botoes.length) {
        e.preventDefault();
        botoes[i].click();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  if (somenteLeitura) return <p className="text-sm text-tinta-suave">Seu acesso é só de leitura.</p>;
  return (
    <form ref={form} action={enviar} className="space-y-3">
      <fieldset>
        <legend className="mb-1.5 text-sm font-bold">Como foi o contato</legend>
        <div className="flex flex-wrap gap-1.5">
          {canais.map(([v, n]) => (
            <label key={v} className="cursor-pointer rounded-full border-2 border-linha px-3 py-1 text-sm font-bold has-[:checked]:border-contorno has-[:checked]:bg-acao has-[:checked]:text-acao-texto">
              <input
                type="radio"
                name="tipo"
                value={v}
                checked={v === canal}
                onChange={() => {
                  setCanal(v);
                  setAgendar("");
                }}
                className="sr-only"
              />
              {n}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm font-bold">
        Observação (opcional)
        <textarea name="observacao" rows={2} maxLength={3000} className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm" placeholder="Ex.: falei com a recepcionista, pediu para ligar depois das 14h" />
      </label>
      {agendar && (
        <label className="block text-sm font-bold">
          {agendar === "agendou" ? "Dia e hora da reunião" : "Quando retornar (vazio = amanhã às 9h)"}
          <input type="datetime-local" name="quando" required={agendar === "agendou"} className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm" />
        </label>
      )}
      <div>
        <p className="mb-1.5 text-sm font-bold">Resultado (atalhos 1 a {Math.min(9, RESULTADOS.length)})</p>
        <div className="flex flex-wrap gap-2">
          {RESULTADOS.map(([v, nome], i) => (
            <button
              key={v}
              type="submit"
              name="resultado"
              value={v}
              disabled={indo}
              onClick={(e) => {
                // "agendou" e "pediu retorno": primeiro mostra o campo de data; o segundo clique envia
                if ((v === "agendou" || v === "pediu_retorno") && agendar !== v) {
                  e.preventDefault();
                  setAgendar(v);
                }
              }}
              className={`rounded-xl border-2 border-contorno px-3 py-2 text-sm font-bold text-tinta shadow-[2px_2px_0_var(--sombra)] transition-transform hover:-translate-y-0.5 disabled:opacity-50 ${COR[v] ?? "bg-superficie"}`}
            >
              {i < 9 && <span className="mr-1.5 text-xs opacity-60">{i + 1}</span>}
              {agendar === v ? (v === "agendou" ? "Confirmar reunião" : "Confirmar retorno") : nome}
            </button>
          ))}
        </div>
      </div>
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
    </form>
  );
}
