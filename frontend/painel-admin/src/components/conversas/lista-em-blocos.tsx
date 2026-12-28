"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";

const POR_BLOCO = 30;
/** Mesmo sem mensagem nova, o que está à vista é conferido de tempos em tempos ("há 5 min", etiquetas). */
const CONFERIR_MS = 30_000;

/**
 * Lista de Conversas (23/12/2026, pedido do Matheus): a barra de rolagem tem o tamanho da lista toda,
 * mas só os blocos de 30 à vista (e os encostados) ficam carregados. O que saiu da tela é solto da
 * memória e volta sozinho ao rolar. Chegou mensagem: só os blocos à vista são lidos de novo.
 * A busca procura em TODAS as conversas (nome ou telefone), não só nas carregadas.
 * 28/12/2026: a mesma peça serve o admin (lista-conversas.tsx) e o painel do cliente; cada um manda o
 * endereço de onde ler, o desenho da linha e as classes.
 */
export function ListaEmBlocos<L extends { id: string }>({
  endereco,
  primeiras,
  total,
  assinatura,
  alturaLinha,
  linha,
  dica,
  vazio = "Nenhuma conversa aqui.",
  className = "",
  classes,
}: {
  /** De onde ler um bloco, já com os filtros (`/api/…?x=y`); a lista põe `bloco` e `busca`. */
  endereco: string;
  /** O primeiro bloco já vem com a tela. */
  primeiras: L[];
  total: number;
  /** O que muda numa linha quando chega mensagem. */
  assinatura: (l: L) => string;
  /** Altura de uma linha enquanto o bloco nunca apareceu (depois vale a altura medida). */
  alturaLinha: number;
  /** O `<li>` de uma conversa. */
  linha: (l: L) => ReactNode;
  dica: string;
  vazio?: string;
  className?: string;
  classes: { busca?: string; campo: string; lista: string; bloco: string; linhas: string; limpar: string };
}) {
  const caixa = useRef<HTMLUListElement>(null);
  const lidos = useRef(new Map<number, string>());
  const [digitado, setDigitado] = useState("");
  const [termo, setTermo] = useState("");
  const [totalBusca, setTotalBusca] = useState<number | null>(null);
  const [aVista, setAVista] = useState<ReadonlySet<number>>(() => new Set([0]));
  const [blocos, setBlocos] = useState<Record<number, L[]>>({});
  const [alturas, setAlturas] = useState<Record<number, number>>({});
  const [relogio, setRelogio] = useState(0);
  const [erro, setErro] = useState(false);

  const quantas = termo ? (totalBusca ?? 1) : total;
  const nBlocos = Math.max(1, Math.ceil(quantas / POR_BLOCO));
  // muda quando chega mensagem (a conversa sobe) ou entra contato novo
  const versao = `${termo}|${relogio}|${total}|${primeiras.map(assinatura).join("~")}`;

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
            const q = new URLSearchParams({ bloco: String(n), ...(termo ? { busca: termo } : {}) });
            const r = await fetch(`${endereco}&${q}`, { signal: parar.signal });
            if (!r.ok) throw new Error();
            const d = (await r.json()) as { linhas: L[]; total: number };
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
  }, [aVista, nBlocos, termo, versao, endereco]);

  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <label className={`relative block shrink-0 ${classes.busca ?? ""}`}>
        <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-suave" />
        <input
          value={digitado}
          onChange={(e) => setDigitado(e.target.value)}
          placeholder={dica}
          aria-label="Buscar conversa"
          maxLength={80}
          className={`w-full rounded-full py-1.5 pr-9 pl-9 text-sm ${classes.campo}`}
        />
        {digitado && (
          <button type="button" onClick={() => setDigitado("")} aria-label="Limpar busca" className={`absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-tinta-suave ${classes.limpar}`}>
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
      <ul ref={caixa} aria-label="Contatos" className={`min-h-0 flex-1 overflow-y-auto ${classes.lista}`}>
        {termo && totalBusca === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-tinta-suave">Ninguém encontrado com “{termo}”.</li>
        ) : !termo && total === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-tinta-suave">{vazio}</li>
        ) : (
          Array.from({ length: nBlocos }, (_, n) => {
            const linhas = aVista.has(n) ? (n === 0 && !termo ? primeiras : blocos[n]) : undefined;
            const cabem = Math.min(POR_BLOCO, Math.max(1, quantas - n * POR_BLOCO));
            return (
              <li key={`${termo}|${n}`} data-bloco={n} data-pronto={linhas ? "1" : undefined} className={`last:border-b-0 ${classes.bloco}`}>
                {linhas ? (
                  <ul className={classes.linhas}>
                    {linhas.map((l) => (
                      <Fragment key={l.id}>{linha(l)}</Fragment>
                    ))}
                  </ul>
                ) : (
                  <div style={{ height: alturas[n] ?? cabem * alturaLinha }} className="px-3 py-3 text-center text-sm text-tinta-suave">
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
