"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Formulario, type AcaoFormulario } from "@/components/formulario";
import type { DiaIa } from "@/lib/horario-ia-dias";

const campo = "w-full min-w-0 rounded-xl border border-linha bg-superficie px-3 py-2 text-[15px] text-tinta";
const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MODOS: [DiaIa["modo"], string][] = [
  ["horario", "Atende neste horário"],
  ["dia_todo", "Atende o dia todo"],
  ["desligada", "Não atende neste dia"],
];

/** Texto para comparar duas listas: não depende da ordem dos dias nem da ordem dos campos (o banco muda as duas). */
const comparavel = (l: DiaIa[]) =>
  l
    .map((d) => [d.data, d.modo, d.de, d.ate].join("|"))
    .sort()
    .join(";");

/** "2026-12-28" → "segunda-feira" (sem fuso: é só a data). */
function diaDaSemana(data: string) {
  const t = new Date(`${data}T00:00:00Z`);
  return Number.isNaN(t.getTime()) ? "" : DIAS[t.getUTCDay()];
}

/** O primeiro dia, a partir de amanhã, que ainda não está na lista. */
function proximoLivre(hoje: string, lista: DiaIa[]) {
  const t = new Date(`${hoje}T00:00:00Z`);
  let d: string;
  do {
    t.setUTCDate(t.getUTCDate() + 1);
    d = t.toISOString().slice(0, 10);
  } while (lista.some((x) => x.data === d));
  return d;
}

/**
 * HORÁRIO DA IA em dias específicos (31/12/2026). A mesma peça no painel do cliente e no admin. Se o
 * outro lado salvar e aqui não houver nada por salvar, a lista se atualiza sozinha.
 */
export function EditorDiasIa({ inicial, salvar, hoje }: { inicial: DiaIa[]; salvar: AcaoFormulario; hoje: string }) {
  const textoInicial = comparavel(inicial);
  const [salvo, setSalvo] = useState(textoInicial);
  const [lista, setLista] = useState(inicial);
  if (textoInicial !== salvo) {
    setSalvo(textoInicial);
    if (comparavel(lista) === salvo || comparavel(lista) === textoInicial) setLista(inicial);
  }
  const mexeu = comparavel(lista) !== textoInicial;
  const trocar = (i: number, muda: Partial<DiaIa>) => setLista((l) => l.map((d, j) => (j === i ? { ...d, ...muda } : d)));

  return (
    <Formulario acao={salvar} textoBotao="Salvar dias específicos" className="space-y-3" manterCampos semRascunho>
      <input type="hidden" name="dados" value={JSON.stringify(lista)} />
      {lista.length === 0 && <p className="rounded-xl border border-dashed border-linha p-3 text-sm text-tinta-suave">Nenhum dia cadastrado. A IA segue o horário da semana.</p>}
      {lista.map((d, i) => (
        <div key={i} className="grid grid-cols-2 items-end gap-2 rounded-xl border border-linha bg-superficie-2 p-3 sm:grid-cols-[170px_minmax(0,1fr)_110px_110px_40px]">
          <label className="col-span-2 min-w-0 sm:col-span-1">
            <span className="mb-0.5 block text-xs font-semibold text-tinta-suave">Dia{d.data && ` (${diaDaSemana(d.data)})`}</span>
            <input className={campo} type="date" required min={hoje} value={d.data} onChange={(e) => trocar(i, { data: e.target.value })} />
          </label>
          <label className="col-span-2 min-w-0 sm:col-span-1">
            <span className="mb-0.5 block text-xs font-semibold text-tinta-suave">O que a IA faz</span>
            <select
              className={campo}
              value={d.modo}
              onChange={(e) => {
                const modo = e.target.value as DiaIa["modo"];
                trocar(i, modo === "horario" ? { modo, de: d.de || "08:00", ate: d.ate || "18:00" } : { modo, de: "", ate: "" });
              }}
            >
              {MODOS.map(([v, nome]) => (
                <option key={v} value={v}>
                  {nome}
                </option>
              ))}
            </select>
          </label>
          {d.modo === "horario" ? (
            <>
              <label className="min-w-0">
                <span className="mb-0.5 block text-xs font-semibold text-tinta-suave">Começa às</span>
                <input className={campo} type="time" required value={d.de} onChange={(e) => trocar(i, { de: e.target.value })} />
              </label>
              <label className="min-w-0">
                <span className="mb-0.5 block text-xs font-semibold text-tinta-suave">Para às</span>
                <input className={campo} type="time" required value={d.ate} onChange={(e) => trocar(i, { ate: e.target.value })} />
              </label>
            </>
          ) : (
            <span aria-hidden className="hidden sm:col-span-2 sm:block" />
          )}
          <div className="col-span-2 flex justify-end sm:col-span-1">
            <button type="button" onClick={() => setLista((l) => l.filter((_, j) => j !== i))} aria-label="Tirar este dia" title="Tirar este dia" className="grid size-10 place-items-center rounded-xl text-tinta-suave transition hover:bg-falha/10 hover:text-falha">
              <Trash2 aria-hidden className="size-4" />
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setLista((l) => [...l, { data: proximoLivre(hoje, l), modo: "horario", de: "08:00", ate: "18:00" }])}
        className="flex w-fit items-center gap-1.5 rounded-full border border-dashed border-linha px-3 py-2 text-sm font-semibold text-tinta-media transition hover:border-azul hover:text-azul"
      >
        <Plus aria-hidden className="size-4" /> Adicionar dia
      </button>
      {mexeu && <p className="text-sm font-semibold text-laranja-suave">Você tem mudanças que ainda não foram salvas.</p>}
    </Formulario>
  );
}
