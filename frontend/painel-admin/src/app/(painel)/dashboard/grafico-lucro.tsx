"use client";

import { useState } from "react";
import type { MesFinanceiro } from "@/lib/financeiro";
import { mesCurto, mesLongo, mesTitulo, reais } from "@/lib/formato";

const ALTURA = 200;

/**
 * Lucro de cada mês: barra para cima = lucro (verde), para baixo = prejuízo (vermelho),
 * a partir de uma linha do zero. Passe o mouse para ver receita e despesa.
 */
export function GraficoLucro({ serie, mesAtual }: { serie: MesFinanceiro[]; mesAtual: string }) {
  const [foco, setFoco] = useState<number | null>(null);
  const maxPos = Math.max(0, ...serie.map((m) => m.lucro));
  const maxNeg = Math.max(0, ...serie.map((m) => -m.lucro));
  const escala = maxPos + maxNeg || 1;
  const zeroY = (maxPos / escala) * ALTURA;
  const vazio = serie.every((m) => m.receita === 0 && m.despesa === 0);
  const ativo = foco ?? serie.findIndex((m) => m.mes === mesAtual);
  const m = serie[ativo];

  if (vazio) {
    return (
      <p className="py-10 text-center text-tinta-suave">
        Ainda não há receitas nem despesas. Cadastre a mensalidade das clínicas ou faça um lançamento.
      </p>
    );
  }

  return (
    <div>
      {m && (
        <div className="mb-4 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm" aria-live="polite">
          <span className="font-titulo text-lg font-bold">{mesTitulo(m.mes)}</span>
          <span>Receita <strong>{reais(m.receita)}</strong></span>
          <span>Despesas <strong>{reais(m.despesa)}</strong></span>
          <span>
            {m.lucro >= 0 ? "Lucro" : "Prejuízo"} <strong>{reais(Math.abs(m.lucro))}</strong>
          </span>
        </div>
      )}

      <div className="relative" style={{ height: ALTURA }} onMouseLeave={() => setFoco(null)}>
        {/* linha do zero */}
        <div className="absolute inset-x-0 border-t-2 border-contorno" style={{ top: zeroY }} />
        <div className="absolute inset-0 flex gap-1.5">
          {serie.map((s, i) => {
            const altura = (Math.abs(s.lucro) / escala) * ALTURA;
            const positivo = s.lucro >= 0;
            return (
              <button
                key={s.mes}
                type="button"
                onMouseEnter={() => setFoco(i)}
                onFocus={() => setFoco(i)}
                aria-label={`${mesLongo(s.mes)}: ${positivo ? "lucro" : "prejuízo"} de ${reais(Math.abs(s.lucro))}`}
                className={`relative flex-1 rounded-md transition-colors ${i === ativo ? "bg-superficie-2" : "hover:bg-superficie-2/60"}`}
              >
                {altura > 0 && (
                  <span
                    className={`absolute inset-x-1 border-2 border-contorno ${
                      positivo ? "rounded-t-md bg-grafico-pos" : "rounded-b-md bg-grafico-neg"
                    }`}
                    style={positivo ? { bottom: ALTURA - zeroY, height: altura } : { top: zeroY, height: altura }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex gap-1.5 text-center text-xs font-bold text-tinta-suave">
        {serie.map((s) => (
          <span key={s.mes} className={`flex-1 ${s.mes === mesAtual ? "text-tinta" : ""}`}>
            {mesCurto(s.mes)}
          </span>
        ))}
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-bold text-tinta-suave hover:text-tinta">Ver em tabela</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left tabular-nums">
            <thead className="text-tinta-suave">
              <tr>
                <th className="py-1.5 font-bold">Mês</th>
                <th className="py-1.5 text-right font-bold">Receita</th>
                <th className="py-1.5 text-right font-bold">Despesas</th>
                <th className="py-1.5 text-right font-bold">Lucro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {serie.map((s) => (
                <tr key={s.mes}>
                  <td className="py-1.5">{mesTitulo(s.mes)}</td>
                  <td className="py-1.5 text-right">{reais(s.receita)}</td>
                  <td className="py-1.5 text-right">{reais(s.despesa)}</td>
                  <td className="py-1.5 text-right font-bold">{reais(s.lucro)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
