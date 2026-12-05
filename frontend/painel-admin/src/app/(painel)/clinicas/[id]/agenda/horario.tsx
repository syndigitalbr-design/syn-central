"use client";

import { useState } from "react";
import { Formulario, type AcaoFormulario } from "@/components/formulario";
import type { Horarios } from "@/db/schema";

/**
 * Horário de atendimento na aba Agenda (03/12/2026): cada dia aberto ou fechado, abre e fecha, e uma
 * pausa (almoço) opcional. "Copiar segunda para os dias úteis" poupa digitação. Grava o mesmo horário
 * da aba Regras.
 */
type Dia = keyof Horarios;
const DIAS: [Dia, string][] = [
  ["seg", "Segunda"],
  ["ter", "Terça"],
  ["qua", "Quarta"],
  ["qui", "Quinta"],
  ["sex", "Sexta"],
  ["sab", "Sábado"],
  ["dom", "Domingo"],
];
type Linha = { aberto: boolean; de: string; ate: string; pausa: boolean; pausaDe: string; pausaAte: string };
const campo = "rounded-lg border-2 border-contorno bg-superficie px-2 py-1.5 text-sm tabular-nums disabled:opacity-40";

function paraLinhas(h: Partial<Horarios>): Record<Dia, Linha> {
  return Object.fromEntries(
    DIAS.map(([d]) => {
      const f = h[d] ?? [];
      if (!f.length) return [d, { aberto: false, de: "08:00", ate: "18:00", pausa: false, pausaDe: "12:00", pausaAte: "13:00" }];
      const pausa = f.length > 1;
      return [d, { aberto: true, de: f[0][0], ate: f[f.length - 1][1], pausa, pausaDe: pausa ? f[0][1] : "12:00", pausaAte: pausa ? f[1][0] : "13:00" }];
    }),
  ) as Record<Dia, Linha>;
}

export function EditorHorario({ inicial, salvar }: { inicial: Partial<Horarios>; salvar: AcaoFormulario }) {
  const [l, setL] = useState(() => paraLinhas(inicial));
  const mudar = (d: Dia, x: Partial<Linha>) => setL((v) => ({ ...v, [d]: { ...v[d], ...x } }));
  return (
    <Formulario acao={salvar} textoBotao="Salvar horário" className="space-y-2" manterCampos>
      <div className="space-y-1.5">
        {DIAS.map(([d, nome]) => {
          const x = l[d];
          return (
            <div key={d} className={`flex flex-wrap items-center gap-2 rounded-xl px-2 py-1.5 ${x.aberto ? "bg-superficie-2" : ""}`}>
              <label className="flex w-28 cursor-pointer items-center gap-2 text-sm font-bold">
                <input type="checkbox" name={`${d}_aberto`} checked={x.aberto} onChange={(e) => mudar(d, { aberto: e.target.checked })} className="size-4 accent-[var(--acao)]" />
                {nome}
              </label>
              {x.aberto ? (
                <>
                  <input type="time" name={`${d}_de`} value={x.de} onChange={(e) => mudar(d, { de: e.target.value })} aria-label={`${nome}: abre`} className={campo} />
                  <span className="text-sm text-tinta-suave">às</span>
                  <input type="time" name={`${d}_ate`} value={x.ate} onChange={(e) => mudar(d, { ate: e.target.value })} aria-label={`${nome}: fecha`} className={campo} />
                  <label className="ml-1 flex cursor-pointer items-center gap-1.5 text-sm">
                    <input type="checkbox" name={`${d}_pausa`} checked={x.pausa} onChange={(e) => mudar(d, { pausa: e.target.checked })} className="size-4 accent-[var(--acao)]" />
                    pausa
                  </label>
                  {x.pausa && (
                    <>
                      <input type="time" name={`${d}_pausaDe`} value={x.pausaDe} onChange={(e) => mudar(d, { pausaDe: e.target.value })} aria-label={`${nome}: pausa começa`} className={campo} />
                      <span className="text-sm text-tinta-suave">às</span>
                      <input type="time" name={`${d}_pausaAte`} value={x.pausaAte} onChange={(e) => mudar(d, { pausaAte: e.target.value })} aria-label={`${nome}: pausa termina`} className={campo} />
                    </>
                  )}
                </>
              ) : (
                <span className="text-sm text-tinta-suave">fechado</span>
              )}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => setL((v) => ({ ...v, ter: { ...v.seg }, qua: { ...v.seg }, qui: { ...v.seg }, sex: { ...v.seg } }))}
        className="text-sm font-bold underline-offset-2 hover:underline"
      >
        Copiar segunda para terça a sexta
      </button>
    </Formulario>
  );
}
