"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { FotoContato } from "../ui";

/** Cor de cada etapa (03/12/2026: CRM mais vivo). Virou cliente = verde, perdido = vermelho. */
const CORES_ETAPA = ["#3b82f6", "#8b5cf6", "#06b6d4", "#f59e0b", "#ec4899", "#14b8a6"];
function corEtapa(etapa: string, nome: string, i: number) {
  const t = `${etapa} ${nome}`.toLowerCase();
  if (/perdid/.test(t)) return "#e8898b"; // vermelho suave (03/12/2026: o forte cansava a leitura)
  if (/cliente|vendid|fechad|ganh/.test(t)) return "#22c55e";
  return CORES_ETAPA[i % CORES_ETAPA.length];
}

export type CartaoCrm = {
  id: string;
  href: string;
  nome: string;
  foto: string | null;
  interesse: string;
  valor: string | null;
  proximo: string | null;
  atrasado: boolean;
  parado: string | null;
  etiquetas: string[];
  responsavel: string;
};
export type ColunaCrm = { etapa: string; nome: string; tipo: string; valor: string | null; cartoes: CartaoCrm[] };

/**
 * Quadro do CRM: arraste o cartão para outra coluna (computador) ou escolha a etapa no cartão
 * (celular). Muda na hora e salva por trás; se der errado, volta e mostra o aviso.
 */
export function QuadroCrm({ colunas, mover }: { colunas: ColunaCrm[]; mover: (contatoId: string, etapa: string) => Promise<string | null> }) {
  const [estado, moverLocal] = useOptimistic(colunas, (atual: ColunaCrm[], { id, etapa }: { id: string; etapa: string }) => {
    const cartao = atual.flatMap((c) => c.cartoes).find((x) => x.id === id);
    if (!cartao) return atual;
    return atual.map((c) => ({ ...c, cartoes: c.etapa === etapa ? [cartao, ...c.cartoes.filter((x) => x.id !== id)] : c.cartoes.filter((x) => x.id !== id) }));
  });
  const [, comecar] = useTransition();
  const [sobre, setSobre] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const levar = (id: string, etapa: string) =>
    comecar(async () => {
      setAviso(null);
      moverLocal({ id, etapa });
      const erro = await mover(id, etapa);
      if (erro) setAviso(erro);
    });

  return (
    <div className="flex flex-col lg:min-h-0 lg:flex-1">
      {aviso && (
        <p role="alert" className="mb-2 rounded-lg border border-linha-forte px-4 py-2 text-sm text-vermelho-suave">
          {aviso}
        </p>
      )}
      <div className="flex snap-x gap-3 overflow-x-auto pb-2 lg:min-h-0 lg:flex-1">
        {estado.map((col, i) => (
          <section
            key={col.etapa}
            onDragOver={(e) => {
              e.preventDefault();
              setSobre(col.etapa);
            }}
            onDragLeave={() => setSobre((s) => (s === col.etapa ? null : s))}
            onDrop={(e) => {
              e.preventDefault();
              setSobre(null);
              const id = e.dataTransfer.getData("text/plain");
              if (id && !col.cartoes.some((x) => x.id === id)) levar(id, col.etapa);
            }}
            style={{ "--cor-etapa": corEtapa(col.etapa, col.nome, i) } as React.CSSProperties}
            className={`flex w-[264px] shrink-0 snap-start flex-col rounded-xl border border-t-4 border-t-[var(--cor-etapa)] bg-superficie-2 xl:min-w-[200px] xl:flex-1 xl:shrink max-lg:max-h-[75dvh] ${sobre === col.etapa ? "border-azul" : "border-linha"}`}
          >
            <header className="border-b border-linha px-3 py-2.5">
              <h2 className="flex items-baseline gap-2 text-[13.5px] font-semibold text-tinta">
                <span className="size-2.5 shrink-0 self-center rounded-full bg-[var(--cor-etapa)]" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{col.nome}</span>
                <span className="rounded-full bg-[var(--cor-etapa)]/15 px-2 font-semibold text-tinta tabular-nums">{col.cartoes.length}</span>
              </h2>
              <p className="mt-0.5 text-[12px] text-tinta-suave tabular-nums">{col.valor ?? "Sem valor informado"}</p>
            </header>
            <ul className="flex min-h-32 flex-1 flex-col gap-2 overflow-y-auto p-2">
              {col.cartoes.map((x) => (
                <li
                  key={x.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", x.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  className="cursor-grab rounded-lg border border-l-[3px] border-linha border-l-[var(--cor-etapa)] bg-superficie p-3 transition hover:-translate-y-0.5 hover:border-linha-forte hover:shadow-md active:cursor-grabbing"
                >
                  <Link href={x.href} scroll={false} draggable={false} className="block">
                    <span className="flex items-center gap-2.5">
                      <FotoContato foto={x.foto} className="size-8" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold text-tinta">{x.nome}</span>
                        {x.interesse && <span className="block truncate text-[12px] text-tinta-media">{x.interesse}</span>}
                      </span>
                    </span>
                    {x.valor && <span className="mt-2 block text-[13px] font-medium text-tinta tabular-nums">{x.valor}</span>}
                    {(x.etiquetas.length > 0 || x.responsavel) && (
                      <span className="mt-2 flex flex-wrap gap-1">
                        {x.etiquetas.map((t) => (
                          <span key={t} className="rounded border border-linha px-1.5 py-0.5 text-[11px] text-tinta-media">
                            {t}
                          </span>
                        ))}
                        {x.responsavel && <span className="ml-auto text-[11px] text-tinta-suave">{x.responsavel}</span>}
                      </span>
                    )}
                    {(x.proximo || x.parado) && (
                      <span className="mt-2 flex flex-wrap justify-between gap-x-2 text-[11.5px]">
                        {x.proximo && <span className={x.atrasado ? "rounded bg-[#e8898b]/15 px-1.5 font-semibold text-tinta" : "text-tinta-media"}>{x.atrasado ? "⏰ " : ""}{x.proximo}</span>}
                        {x.parado && <span className="text-laranja-suave">{x.parado}</span>}
                      </span>
                    )}
                  </Link>
                  <label className="mt-2 flex items-center gap-1.5 text-[11px] text-tinta-suave lg:hidden">
                    Mover para
                    <select value={col.etapa} onChange={(e) => levar(x.id, e.target.value)} className="min-w-0 flex-1 rounded-md border border-linha bg-papel px-1.5 py-1 text-[12px] text-tinta">
                      {estado.map((c) => (
                        <option key={c.etapa} value={c.etapa}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** Caixinha de concluir tarefa (salva na hora). */
export function ConcluirTarefa({ id, concluir }: { id: string; concluir: (id: string) => Promise<string | null> }) {
  const [enviando, comecar] = useTransition();
  return (
    <input
      type="checkbox"
      aria-label="Concluir a tarefa"
      disabled={enviando}
      checked={enviando}
      onChange={() => comecar(async () => void (await concluir(id)))}
      className="mt-0.5 size-4 shrink-0 cursor-pointer accent-[#27488f]"
    />
  );
}

/** Editor das etapas do funil: renomear, criar, apagar e mudar a ordem. */
export function EditorEtapas({ etapas }: { etapas: { chave: string; nome: string; tipo: string }[] }) {
  const [lista, setLista] = useState(etapas);
  const trocar = (i: number, j: number) =>
    setLista((l) => {
      const n = [...l];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const explica: Record<string, string> = { ganho: "Venda feita", perdido: "Perdido" };
  return (
    <div className="space-y-2">
      {lista.map((e, i) => (
        <div key={e.chave || `nova-${i}`} className="flex items-center gap-2">
          <input type="hidden" name="chave" value={e.chave} />
          <input type="hidden" name="tipo" value={e.tipo} />
          <input
            name="nome"
            value={e.nome}
            maxLength={30}
            aria-label={`Etapa ${i + 1}`}
            onChange={(ev) => setLista((l) => l.map((x, k) => (k === i ? { ...x, nome: ev.target.value } : x)))}
            className="min-w-0 flex-1 rounded-lg border border-linha-forte bg-superficie px-3 py-2 text-sm text-tinta"
          />
          <span className="w-24 shrink-0 text-xs text-tinta-suave">{i === 0 ? "Entrada" : (explica[e.tipo] ?? "")}</span>
          <button type="button" disabled={i <= 1 || i === 0} onClick={() => trocar(i, i - 1)} className="rounded-md border border-linha px-2 py-1.5 text-xs text-tinta-media disabled:opacity-30">
            Subir
          </button>
          <button type="button" disabled={i === 0 || i === lista.length - 1} onClick={() => trocar(i, i + 1)} className="rounded-md border border-linha px-2 py-1.5 text-xs text-tinta-media disabled:opacity-30">
            Descer
          </button>
          <button type="button" disabled={i === 0 || e.tipo !== "aberta"} onClick={() => setLista((l) => l.filter((_, k) => k !== i))} className="rounded-md border border-linha px-2 py-1.5 text-xs text-tinta-media disabled:opacity-30">
            Apagar
          </button>
        </div>
      ))}
      <button
        type="button"
        disabled={lista.length >= 10}
        onClick={() =>
          setLista((l) => {
            const i = l.findIndex((x) => x.tipo !== "aberta");
            const em = i < 0 ? l.length : i;
            return [...l.slice(0, em), { chave: "", nome: "Nova etapa", tipo: "aberta" }, ...l.slice(em)];
          })
        }
        className="text-sm font-medium text-azul hover:underline disabled:opacity-40"
      >
        Adicionar etapa
      </button>
    </div>
  );
}
