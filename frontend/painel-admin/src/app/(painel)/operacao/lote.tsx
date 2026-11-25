"use client";

import { useContext, useState, useTransition, type ReactNode } from "react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { Aviso } from "@/components/ui";
import { ColocarNaCadencia } from "./mensagens";

type Item = { id: string; conteudo: ReactNode };

/**
 * Lista com caixinhas para ações em lote (Follow-ups e Prospecção): marque vários leads e
 * adie todos de uma vez ou troque o responsável.
 */
export function ListaEmLote({
  itens,
  equipe,
  adiar,
  responsavel,
  cadencias = [],
  colocar,
  apagar,
}: {
  itens: Item[];
  equipe: { id: string; nome: string }[];
  adiar: (ids: string[], dias: number) => Promise<Resultado>;
  responsavel: (ids: string[], id: string) => Promise<Resultado>;
  cadencias?: { id: string; nome: string }[];
  colocar?: (ids: string[], cadenciaId: string) => Promise<Resultado>;
  /** apagar leads de vez (pede confirmação) */
  apagar?: (ids: string[]) => Promise<Resultado>;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [r, setR] = useState<Resultado>(null);
  const [indo, comecar] = useTransition();
  const todos = itens.length > 0 && marcados.size === itens.length;
  const fazer = (f: () => Promise<Resultado>) =>
    comecar(async () => {
      const x = await f();
      setR(x);
      if (x?.ok) setMarcados(new Set());
    });

  return (
    <div>
      <div className="sticky top-0 z-10 mb-2 flex flex-wrap items-center gap-2 rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm">
        <label className="flex items-center gap-2 font-bold">
          <input
            type="checkbox"
            checked={todos}
            onChange={() => setMarcados(todos ? new Set() : new Set(itens.map((i) => i.id)))}
            className="size-4 accent-[var(--acao)]"
          />
          {marcados.size ? `${marcados.size} marcado${marcados.size > 1 ? "s" : ""}` : "Marcar todos"}
        </label>
        {marcados.size > 0 && !somenteLeitura && (
          <>
            {[1, 3, 7].map((d) => (
              <button key={d} type="button" disabled={indo} className="botao botao-secundario px-2.5 py-1 text-xs" onClick={() => fazer(() => adiar([...marcados], d))}>
                Adiar {d} {d === 1 ? "dia" : "dias"}
              </button>
            ))}
            <select
              defaultValue=""
              disabled={indo}
              aria-label="Trocar responsável"
              className="rounded-full border-2 border-contorno bg-superficie px-2 py-1 text-xs"
              onChange={(e) => {
                if (e.target.value) fazer(() => responsavel([...marcados], e.target.value));
                e.target.value = "";
              }}
            >
              <option value="">Responsável…</option>
              <option value="ninguem">Ninguém</option>
              {equipe.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                </option>
              ))}
            </select>
            {apagar && (
              <button
                type="button"
                disabled={indo}
                className="rounded-full border-2 border-falha px-2.5 py-1 text-xs font-bold text-falha hover:bg-falha/10"
                onClick={() => {
                  const n = marcados.size;
                  if (confirm(`Apagar ${n} ${n === 1 ? "lead" : "leads"} de vez? Somem também a linha do tempo, as tarefas e as cadências. Não dá para desfazer.`)) fazer(() => apagar([...marcados]));
                }}
              >
                Apagar
              </button>
            )}
            {colocar && (
              <ColocarNaCadencia
                ids={[...marcados]}
                cadencias={cadencias}
                colocar={colocar}
                pequeno
                aoTerminar={(x) => {
                  setR(x);
                  if (x?.ok) setMarcados(new Set());
                }}
              />
            )}
          </>
        )}
      </div>
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
      <ul className="mt-2 divide-y-2 divide-dashed divide-linha">
        {itens.map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-2">
            <input
              type="checkbox"
              aria-label="Marcar"
              checked={marcados.has(i.id)}
              onChange={() =>
                setMarcados((m) => {
                  const n = new Set(m);
                  if (n.has(i.id)) n.delete(i.id);
                  else n.add(i.id);
                  return n;
                })
              }
              className="size-4 shrink-0 accent-[var(--acao)]"
            />
            <div className="min-w-0 flex-1">{i.conteudo}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
