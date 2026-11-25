"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { acaoSalvarCadencia } from "../acoes";

type Passo = { dia: number; canal: string; texto: string };

/** Editor de cadência: nome, ligada/desligada e os passos (dia, canal, o que fazer). */
export function EditorCadencia({
  id,
  nome,
  ativa,
  passos: iniciais,
  canais,
}: {
  id?: string;
  nome?: string;
  ativa?: boolean;
  passos?: Passo[];
  canais: [string, string][];
}) {
  const [passos, setPassos] = useState<Passo[]>(iniciais?.length ? iniciais : [{ dia: 0, canal: "whatsapp", texto: "" }]);
  const mudar = (i: number, p: Partial<Passo>) => setPassos((ps) => ps.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const trocar = (i: number, j: number) =>
    setPassos((ps) => {
      const n = [...ps];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const campo = "rounded-xl border-2 border-contorno bg-superficie px-2.5 py-1.5 text-sm";

  return (
    <Formulario acao={acaoSalvarCadencia} textoBotao={id ? "Salvar cadência" : "Criar cadência"} key={id ?? "nova"}>
      {id && <input type="hidden" name="id" value={id} />}
      <input type="hidden" name="passos" value={JSON.stringify(passos)} />
      <div className="flex flex-wrap items-end gap-3">
        <label className="block min-w-56 flex-1 text-sm font-bold">
          Nome
          <input name="nome" required maxLength={80} defaultValue={nome} className={`${campo} w-full`} placeholder="Ex.: Clínicas de estética (10 dias)" />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm font-bold">
          <input type="checkbox" name="ativa" defaultChecked={ativa ?? true} className="size-4 accent-[var(--acao)]" /> Ligada
        </label>
      </div>
      <ol className="space-y-2">
        {passos.map((p, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-linha p-2">
            <span className="w-6 text-center font-bold text-tinta-suave">{i + 1}</span>
            <label className="flex items-center gap-1 text-sm">
              Dia
              <input
                type="number"
                min={0}
                max={90}
                value={p.dia}
                onChange={(e) => mudar(i, { dia: Math.max(0, Math.min(90, Number(e.target.value) || 0)) })}
                className={`${campo} w-16`}
                aria-label={`Dia do passo ${i + 1}`}
              />
            </label>
            <select value={p.canal} onChange={(e) => mudar(i, { canal: e.target.value })} className={campo} aria-label={`Canal do passo ${i + 1}`}>
              {canais.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <input
              value={p.texto}
              maxLength={300}
              onChange={(e) => mudar(i, { texto: e.target.value })}
              placeholder="O que fazer (opcional)"
              className={`${campo} min-w-40 flex-1`}
              aria-label={`Descrição do passo ${i + 1}`}
            />
            <span className="flex gap-1">
              <button type="button" disabled={i === 0} onClick={() => trocar(i, i - 1)} className="rounded-full p-1 hover:bg-superficie-2 disabled:opacity-30" aria-label="Subir">
                <ArrowUp className="size-4" />
              </button>
              <button type="button" disabled={i === passos.length - 1} onClick={() => trocar(i, i + 1)} className="rounded-full p-1 hover:bg-superficie-2 disabled:opacity-30" aria-label="Descer">
                <ArrowDown className="size-4" />
              </button>
              <button
                type="button"
                disabled={passos.length === 1}
                onClick={() => setPassos((ps) => ps.filter((_, j) => j !== i))}
                className="rounded-full p-1 text-falha hover:bg-superficie-2 disabled:opacity-30"
                aria-label="Tirar passo"
              >
                <Trash2 className="size-4" />
              </button>
            </span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        disabled={passos.length >= 20}
        onClick={() => setPassos((ps) => [...ps, { dia: (ps.at(-1)?.dia ?? 0) + 2, canal: "whatsapp", texto: "" }])}
        className="botao botao-secundario px-3 py-1.5 text-sm"
      >
        <Plus aria-hidden className="size-4" /> Passo
      </button>
      <p className="text-xs text-tinta-suave">Dia 0 = o dia em que o lead entra. Os passos são ordenados pelo dia ao salvar. Cada passo vira uma tarefa às 9h na Agenda.</p>
    </Formulario>
  );
}
