"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Headset, Search, UserRound, Users, X } from "lucide-react";
import type { LinhaConversa } from "@/lib/conversas-lista";

const POR_BLOCO = 30;
/** Altura de uma linha enquanto o bloco nunca apareceu (depois vale a altura medida). */
const ALTURA_LINHA = 62;
/** Mesmo sem mensagem nova, o que está à vista é conferido de tempos em tempos ("há 5 min", etiquetas). */
const CONFERIR_MS = 30_000;

/**
 * Lista de Conversas (23/12/2026, pedido do Matheus): a barra de rolagem tem o tamanho da lista toda,
 * mas só os blocos de 30 à vista (e os encostados) ficam carregados. O que saiu da tela é solto da
 * memória e volta sozinho ao rolar. Chegou mensagem: só os blocos à vista são lidos de novo.
 * A busca procura em TODAS as conversas (nome ou telefone), não só nas carregadas.
 */
export function ListaConversas({
  dono,
  so,
  primeiras,
  total,
  aberta,
  modeloHref,
  className,
}: {
  dono: { tipo: "clinica" | "recurso"; id: string };
  so?: "contatos" | "grupos";
  /** O primeiro bloco já vem com a tela. */
  primeiras: LinhaConversa[];
  total: number;
  aberta?: string;
  /** Link de uma conversa, com `__ID__` no lugar do contato. */
  modeloHref: string;
  className: string;
}) {
  const caixa = useRef<HTMLUListElement>(null);
  const lidos = useRef(new Map<number, string>());
  const [digitado, setDigitado] = useState("");
  const [termo, setTermo] = useState("");
  const [totalBusca, setTotalBusca] = useState<number | null>(null);
  const [aVista, setAVista] = useState<ReadonlySet<number>>(() => new Set([0]));
  const [blocos, setBlocos] = useState<Record<number, LinhaConversa[]>>({});
  const [alturas, setAlturas] = useState<Record<number, number>>({});
  const [relogio, setRelogio] = useState(0);
  const [erro, setErro] = useState(false);

  const quantas = termo ? (totalBusca ?? 1) : total;
  const nBlocos = Math.max(1, Math.ceil(quantas / POR_BLOCO));
  // muda quando chega mensagem (a conversa sobe) ou entra contato novo
  const versao = `${termo}|${relogio}|${total}|${primeiras.map((l) => `${l.id}${l.texto}${l.esperando}${l.parada}${l.desligada}`).join("~")}`;

  useEffect(() => {
    if (digitado.trim() === termo) return;
    const t = setTimeout(() => {
      lidos.current.clear();
      setBlocos({});
      setAlturas({});
      setTotalBusca(null);
      setAVista(new Set([0]));
      setErro(false);
      setTermo(digitado.trim());
      caixa.current?.scrollTo({ top: 0 });
    }, 300);
    return () => clearTimeout(t);
  }, [digitado, termo]);

  useEffect(() => {
    const t = setInterval(() => !document.hidden && setRelogio((r) => r + 1), CONFERIR_MS);
    return () => clearInterval(t);
  }, []);

  // quais blocos estão à vista: os que saem são soltos, guardando só a altura
  useEffect(() => {
    const raiz = caixa.current;
    if (!raiz) return;
    const olho = new IntersectionObserver(
      (vistos) => {
        const sairam: number[] = [];
        const medidas: Record<number, number> = {};
        for (const v of vistos) {
          const el = v.target as HTMLElement;
          const n = Number(el.dataset.bloco);
          if (v.isIntersecting) continue;
          sairam.push(n);
          if (el.dataset.pronto && v.boundingClientRect.height > 0) medidas[n] = v.boundingClientRect.height;
        }
        const entraram = vistos.filter((v) => v.isIntersecting).map((v) => Number((v.target as HTMLElement).dataset.bloco));
        if (sairam.length) {
          for (const n of sairam) lidos.current.delete(n);
          setAlturas((a) => ({ ...a, ...medidas }));
          setBlocos((b) => Object.fromEntries(Object.entries(b).filter(([n]) => !sairam.includes(Number(n)))));
        }
        setAVista((a) => new Set([...[...a].filter((n) => !sairam.includes(n)), ...entraram]));
      },
      { root: raiz, rootMargin: "400px 0px" },
    );
    raiz.querySelectorAll("[data-bloco]").forEach((el) => olho.observe(el));
    return () => olho.disconnect();
  }, [nBlocos, termo]);

  // lê o que está à vista e ainda não foi lido nesta versão (o 1º bloco, sem busca, já vem com a tela)
  useEffect(() => {
    const parar = new AbortController();
    const t = setTimeout(async () => {
      const faltam = [...aVista].filter((n) => n < nBlocos && (termo || n > 0) && lidos.current.get(n) !== versao);
      await Promise.all(
        faltam.map(async (n) => {
          try {
            const q = new URLSearchParams({ tipo: dono.tipo, id: dono.id, bloco: String(n), ...(so ? { so } : {}), ...(termo ? { busca: termo } : {}) });
            const r = await fetch(`/api/conversas/lista?${q}`, { signal: parar.signal });
            if (!r.ok) throw new Error();
            const d = (await r.json()) as { linhas: LinhaConversa[]; total: number };
            if (parar.signal.aborted) return;
            lidos.current.set(n, versao);
            setErro(false);
            setBlocos((b) => ({ ...b, [n]: d.linhas }));
            if (termo) setTotalBusca(d.total);
          } catch {
            if (!parar.signal.aborted) setErro(true);
          }
        }),
      );
    }, 100);
    return () => {
      clearTimeout(t);
      parar.abort();
    };
  }, [aVista, nBlocos, termo, versao, dono.tipo, dono.id, so]);

  return (
    <div className={`flex min-h-0 flex-col gap-2 ${className}`}>
      <label className="relative block shrink-0">
        <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-suave" />
        <input
          value={digitado}
          onChange={(e) => setDigitado(e.target.value)}
          placeholder={so === "grupos" ? "Buscar grupo…" : "Buscar por nome ou telefone…"}
          aria-label="Buscar conversa"
          maxLength={80}
          className="w-full rounded-full border-2 border-contorno bg-superficie py-1.5 pr-9 pl-9 text-sm"
        />
        {digitado && (
          <button type="button" onClick={() => setDigitado("")} aria-label="Limpar busca" className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-tinta-suave hover:bg-superficie-2">
            <X aria-hidden className="size-4" />
          </button>
        )}
      </label>
      {termo && totalBusca !== null && totalBusca > 0 && (
        <p className="shrink-0 px-2 text-xs text-tinta-suave" aria-live="polite">
          {totalBusca} {totalBusca === 1 ? "encontrada" : "encontradas"}
        </p>
      )}
      {erro && <p className="shrink-0 px-2 text-xs font-bold text-falha">Não deu para carregar parte da lista. Tentando de novo…</p>}
      <ul ref={caixa} aria-label="Contatos" className="cartao min-h-0 flex-1 overflow-y-auto">
        {termo && totalBusca === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-tinta-suave">Ninguém encontrado com “{termo}”.</li>
        ) : (
          Array.from({ length: nBlocos }, (_, n) => {
            const linhas = aVista.has(n) ? (n === 0 && !termo ? primeiras : blocos[n]) : undefined;
            const cabem = Math.min(POR_BLOCO, Math.max(1, quantas - n * POR_BLOCO));
            return (
              <li key={`${termo}|${n}`} data-bloco={n} data-pronto={linhas ? "1" : undefined} className="border-b-2 border-dashed border-linha last:border-b-0">
                {linhas ? (
                  <ul className="divide-y-2 divide-dashed divide-linha">
                    {linhas.map((l) => (
                      <Linha key={l.id} l={l} aberta={l.id === aberta} href={modeloHref.replace("__ID__", l.id)} />
                    ))}
                  </ul>
                ) : (
                  <div style={{ height: alturas[n] ?? cabem * ALTURA_LINHA }} className="px-3 py-3 text-center text-sm text-tinta-suave">
                    Carregando…
                  </div>
                )}
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

const etiqueta = "rounded-full border-2 border-contorno px-1.5 text-[11px] font-bold";

function Linha({ l, aberta, href }: { l: LinhaConversa; aberta: boolean; href: string }) {
  const Icone = l.icone === "grupo" ? Users : l.icone === "pessoa" ? UserRound : null;
  return (
    <li>
      <Link href={href} scroll={false} prefetch={false} aria-current={aberta ? "true" : undefined} className={`item-lista flex gap-3 px-3 py-2 ${aberta ? "bg-superficie-2" : ""}`}>
        {l.foto ? (
          // eslint-disable-next-line @next/next/no-img-element -- imagem pequena guardada no banco (data URL)
          <img src={l.foto} alt="" className="size-10 shrink-0 rounded-full border-2 border-contorno object-cover" />
        ) : (
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-contorno bg-secundaria font-titulo font-extrabold text-[#211d3a]">
            {Icone ? <Icone className="size-5" strokeWidth={2.5} /> : l.nome.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate font-bold">{l.nome}</span>
            {l.ha && <span className="shrink-0 text-xs text-tinta-suave">{l.ha}</span>}
          </span>
          <span className="block truncate text-sm text-tinta-suave">
            {l.quem && <strong>{l.quem}: </strong>}
            {l.texto}
          </span>
          {(l.esperando || l.parada || l.desligada) && (
            <span className="mt-1 flex flex-wrap gap-1">
              {l.esperando && (
                <span className={`inline-flex items-center gap-1 bg-atencao text-[#211d3a] ${etiqueta}`}>
                  <Headset aria-hidden className="size-3" /> esperando humano
                </span>
              )}
              {l.parada && <span className={`bg-superficie ${etiqueta}`}>IA parada nesta conversa</span>}
              {l.desligada && <span className={`bg-superficie ${etiqueta}`}>Resposta desligada aqui</span>}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
