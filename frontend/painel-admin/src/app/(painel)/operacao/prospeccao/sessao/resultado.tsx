"use client";

import { useActionState, useContext, useEffect, useRef, useState } from "react";
import { SomenteLeitura, type AcaoFormulario } from "@/components/formulario";
import { Aviso } from "@/components/ui";

const RESULTADOS: [string, string, string][] = [
  ["nao_atendeu", "Não atendeu", "bg-superficie"],
  ["sem_resposta", "Sem resposta", "bg-superficie"],
  ["caixa_postal", "Caixa postal", "bg-superficie"],
  ["respondeu", "Respondeu", "bg-secundaria/40"],
  ["interessado", "Interessado", "bg-secundaria/40"],
  ["agendou", "Agendou reunião", "bg-acao"],
  ["nao_interessado", "Não tem interesse", "bg-falha/20"],
];

/**
 * Resultado do contato na sessão de prospecção: escolhe o canal, clica no resultado e pronto
 * (atalhos 1 a 7). "Agendou" pede o dia e a hora antes.
 */
export function ResultadoSessao({ acao, canais, canalInicial }: { acao: AcaoFormulario; canais: [string, string][]; canalInicial: string }) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [r, enviar, indo] = useActionState(acao, null);
  const [agendar, setAgendar] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (alvo.closest("input, textarea, select") || e.ctrlKey || e.metaKey || e.altKey) return;
      const i = Number(e.key) - 1;
      if (i >= 0 && i < RESULTADOS.length) {
        e.preventDefault();
        form.current?.querySelector<HTMLButtonElement>(`button[value="${RESULTADOS[i][0]}"]`)?.click();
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
              <input type="radio" name="tipo" value={v} defaultChecked={v === canalInicial} className="sr-only" />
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
          Dia e hora da reunião
          <input type="datetime-local" name="quando" required className="w-full rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm" />
        </label>
      )}
      <div>
        <p className="mb-1.5 text-sm font-bold">Resultado (atalhos 1 a 7)</p>
        <div className="flex flex-wrap gap-2">
          {RESULTADOS.map(([v, nome, cor], i) => (
            <button
              key={v}
              type="submit"
              name="resultado"
              value={v}
              disabled={indo}
              onClick={(e) => {
                // "agendou": primeiro mostra o campo de data; o segundo clique envia
                if (v === "agendou" && !agendar) {
                  e.preventDefault();
                  setAgendar(true);
                }
              }}
              className={`rounded-xl border-2 border-contorno px-3 py-2 text-sm font-bold text-tinta shadow-[2px_2px_0_var(--sombra)] transition-transform hover:-translate-y-0.5 disabled:opacity-50 ${cor} ${v === "agendou" ? "text-[#211d3a]" : ""}`}
            >
              <span className="mr-1.5 text-xs opacity-60">{i + 1}</span>
              {v === "agendou" && agendar ? "Confirmar reunião" : nome}
            </button>
          ))}
        </div>
      </div>
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
    </form>
  );
}
