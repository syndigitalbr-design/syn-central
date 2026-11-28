"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { CalendarClock, GripVertical } from "lucide-react";
import { FotoContato } from "../ui";

export type CartaoCrm = { id: string; nome: string; foto: string | null; valor: string | null; proximo: string | null; atrasado: boolean; notas: string; ultima: string };
export type ColunaCrm = { etapa: string; nome: string; cor: string; valor: string | null; cartoes: CartaoCrm[] };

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
    <>
      {aviso && (
        <p role="alert" className="mb-3 rounded-xl border border-[#ef4444]/40 bg-[#ef4444]/10 px-4 py-2 text-sm text-vermelho-suave">
          {aviso}
        </p>
      )}
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
        {estado.map((col) => (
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
            className={`flex max-h-[calc(100dvh-16rem)] min-h-64 w-[272px] shrink-0 snap-start xl:w-auto xl:min-w-[190px] xl:flex-1 xl:shrink flex-col rounded-2xl border bg-superficie-2/70 transition ${sobre === col.etapa ? "border-[#3b82f6] bg-[#2563eb]/8" : "border-linha"}`}
          >
            <header className="flex items-center gap-2 px-3.5 pt-3 pb-2">
              <span className={`size-2.5 shrink-0 rounded-full ${col.cor}`} />
              <h2 className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-tinta">{col.nome}</h2>
              <span className="rounded-full bg-superficie px-2 py-0.5 text-[11px] font-semibold text-tinta-media">{col.cartoes.length}</span>
            </header>
            {col.valor && <p className="px-3.5 pb-2 text-[11.5px] text-tinta-suave">{col.valor}</p>}
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5">
              {col.cartoes.length === 0 && <li className="rounded-xl border border-dashed border-linha px-3 py-6 text-center text-xs text-tinta-suave">Arraste um cartão para cá</li>}
              {col.cartoes.map((x) => (
                <li
                  key={x.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", x.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  className="group cursor-grab rounded-xl border border-linha bg-superficie p-3 shadow-[0_4px_14px_-10px_rgb(0_0_0/0.35)] transition hover:border-linha-forte active:cursor-grabbing"
                >
                  <Link href={`/crm?c=${x.id}`} className="flex items-center gap-2.5" draggable={false}>
                    <FotoContato foto={x.foto} className="size-9" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold text-tinta">{x.nome}</span>
                      <span className="block truncate text-[11.5px] text-tinta-suave">{x.ultima}</span>
                    </span>
                    <GripVertical aria-hidden className="size-4 shrink-0 text-tinta-suave opacity-0 transition group-hover:opacity-100 max-sm:hidden" />
                  </Link>
                  {(x.valor || x.proximo || x.notas) && (
                    <div className="mt-2 space-y-1 text-[11.5px]">
                      {x.valor && <p className="font-semibold text-verde-suave">{x.valor}</p>}
                      {x.proximo && (
                        <p className={`inline-flex items-center gap-1 ${x.atrasado ? "font-semibold text-vermelho-suave" : "text-tinta-media"}`}>
                          <CalendarClock className="size-3.5" /> {x.proximo}
                        </p>
                      )}
                      {x.notas && <p className="line-clamp-2 text-tinta-suave">{x.notas}</p>}
                    </div>
                  )}
                  <label className="mt-2 flex items-center gap-1.5 text-[11px] text-tinta-suave sm:hidden">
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
    </>
  );
}
