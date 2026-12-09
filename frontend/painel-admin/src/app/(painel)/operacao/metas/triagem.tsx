"use client";

import { useState, useTransition } from "react";
import { Hand, Inbox, Send, Undo2 } from "lucide-react";
import type { Resultado } from "@/components/formulario";
import { Avatar } from "@/components/avatar";

type Lead = { id: string; empresa: string; nicho: string | null; cidade: string | null; bairro: string | null; porque: string | null; origem: string | null; fone: string };
type Pessoa = { id: string; nome: string; fotoUrl: string | null; leads: number };

const primeiro = (n: string) => n.trim().split(/\s+/)[0];
const botao =
  "inline-flex items-center gap-1.5 rounded-full border-2 border-contorno px-4 py-2 text-sm font-bold shadow-[3px_3px_0_var(--sombra)] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none disabled:opacity-50";

/**
 * TRIAGEM (09/12/2026): o monte de leads sem dono. Puxe os próximos N para você (ou para alguém),
 * ou marque um por um e passe. Cada pessoa vê os seus em Prospectar.
 */
export function Triagem({
  leads,
  pessoas,
  euId,
  grupo,
  nicho,
  puxar,
  distribuir,
}: {
  leads: Lead[];
  pessoas: Pessoa[];
  euId: string;
  grupo: string;
  nicho: string;
  puxar: (para: string, n: number, grupo: string, nicho: string) => Promise<Resultado>;
  distribuir: (ids: string[], para: string) => Promise<Resultado>;
}) {
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [quantos, setQuantos] = useState(10);
  const [para, setPara] = useState(euId);
  const [aviso, setAviso] = useState<Resultado>(null);
  const [indo, comecar] = useTransition();
  const fazer = (f: () => Promise<Resultado>) =>
    comecar(async () => {
      const r = await f();
      setAviso(r);
      if (!r?.erro) setMarcados(new Set());
    });
  const alternar = (id: string) =>
    setMarcados((m) => {
      const n = new Set(m);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const nomeDe = (id: string) => (id === euId ? "mim" : primeiro(pessoas.find((p) => p.id === id)?.nome ?? ""));

  return (
    <div className="space-y-4">
      {/* com quem está cada lead */}
      <div className="flex flex-wrap gap-2">
        <span className="flex items-center gap-2 rounded-2xl border-2 border-contorno bg-atencao/20 px-3 py-2 text-sm font-bold">
          <Inbox aria-hidden className="size-5" /> No monte: <span className="font-titulo text-xl">{leads.length}</span>
        </span>
        {pessoas.map((p) => (
          <span key={p.id} className="flex items-center gap-2 rounded-2xl border-2 border-linha bg-superficie px-3 py-2 text-sm font-bold">
            <Avatar nome={p.nome} foto={p.fotoUrl} tamanho="size-7 text-xs" />
            {primeiro(p.nome)}: <span className="font-titulo text-xl">{p.leads}</span>
            <span className="font-normal text-tinta-suave">em prospecção</span>
          </span>
        ))}
      </div>

      {/* puxar de uma vez */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-contorno bg-superficie p-3 shadow-[4px_4px_0_var(--sombra)]">
        <span className="font-extrabold">Puxar</span>
        <select value={quantos} onChange={(e) => setQuantos(Number(e.target.value))} className="rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm font-bold" aria-label="Quantos">
          {[5, 10, 20, 30, 50, 100].map((n) => (
            <option key={n} value={n}>
              {n} leads
            </option>
          ))}
        </select>
        <span className="font-extrabold">para</span>
        <select value={para} onChange={(e) => setPara(e.target.value)} className="rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm font-bold" aria-label="Para quem">
          {pessoas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id === euId ? "mim" : primeiro(p.nome)}
            </option>
          ))}
        </select>
        <button type="button" disabled={indo || !leads.length} onClick={() => fazer(() => puxar(para, quantos, grupo, nicho))} className={`${botao} bg-acao text-acao-texto`}>
          <Hand aria-hidden className="size-4" /> {indo ? "Puxando…" : "Puxar"}
        </button>
        <span className="text-xs text-tinta-suave">Os mais antigos primeiro{grupo || nicho ? `, só de ${[grupo, nicho].filter(Boolean).join(" · ")}` : ""}.</span>
      </div>

      {/* passar os marcados */}
      {marcados.size > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-2xl border-2 border-contorno bg-acao/20 p-3 backdrop-blur">
          <b>{marcados.size} marcados →</b>
          {pessoas.map((p) => (
            <button key={p.id} type="button" disabled={indo} onClick={() => fazer(() => distribuir([...marcados], p.id === euId ? "eu" : p.id))} className={`${botao} bg-superficie py-1`}>
              <Send aria-hidden className="size-3.5" /> para {nomeDe(p.id)}
            </button>
          ))}
          <button type="button" onClick={() => setMarcados(new Set())} className="ml-auto text-sm font-bold underline">
            desmarcar
          </button>
        </div>
      )}
      {aviso && <p className={`text-sm font-bold ${aviso.erro ? "text-falha" : "text-ok"}`}>{aviso.erro ?? aviso.ok}</p>}

      {leads.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-linha p-6 text-center text-tinta-suave">
          O monte está vazio. Traga leads com a IA na aba <b>Prospecção</b>: eles caem aqui.
        </p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {leads.map((l) => {
            const marcado = marcados.has(l.id);
            return (
              <li key={l.id}>
                <label className={`flex h-full cursor-pointer gap-3 rounded-2xl border-2 p-3 ${marcado ? "border-contorno bg-acao/15" : "border-linha bg-superficie hover:border-contorno"}`}>
                  <input type="checkbox" checked={marcado} onChange={() => alternar(l.id)} className="mt-1 size-4 shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate font-extrabold">{l.empresa}</span>
                    <span className="block truncate text-xs text-tinta-suave">{[l.nicho, [l.cidade, l.bairro].filter(Boolean).join(" · "), l.fone].filter(Boolean).join(" · ")}</span>
                    {l.porque && <span className="mt-1 line-clamp-2 block text-xs">💡 {l.porque}</span>}
                    {l.origem && <span className="mt-1 inline-block rounded-full bg-superficie-2 px-2 text-[11px] font-bold">{l.origem}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {leads.length > 0 && (
        <p className="flex items-center gap-1 text-xs text-tinta-suave">
          <Undo2 aria-hidden className="size-3.5" /> Para devolver um lead ao monte, use &quot;Devolver este lead ao monte&quot; em Prospectar.
        </p>
      )}
    </div>
  );
}
