"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Cotacao = { valor: number; variacao: number | null; aoVivo: boolean };

/**
 * Dólar do Início em tempo real (03/12/2026, pedido do Matheus): pergunta ao servidor de 5 em 5
 * segundos (o servidor busca no Yahoo Finance, com a AwesomeAPI de reserva) e pisca quando o valor muda. Mostra "ao vivo" ou, se o
 * serviço cair, "cotação salva".
 */
export function DolarAoVivo({ inicial }: { inicial: Cotacao }) {
  const [c, setC] = useState(inicial);
  const [mudou, setMudou] = useState<"subiu" | "caiu" | null>(null);
  const anterior = useRef(inicial.valor);

  useEffect(() => {
    let vivo = true;
    async function buscar() {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/dolar", { cache: "no-store" });
        if (!r.ok) return;
        const novo = (await r.json()) as Cotacao;
        if (!vivo || !(novo.valor > 0)) return;
        if (novo.valor.toFixed(2) !== anterior.current.toFixed(2)) {
          setMudou(novo.valor > anterior.current ? "subiu" : "caiu");
          setTimeout(() => vivo && setMudou(null), 1500);
          anterior.current = novo.valor;
        }
        setC(novo);
      } catch {
        // sem internet: fica o último valor
      }
    }
    const t = setInterval(buscar, 5_000);
    document.addEventListener("visibilitychange", buscar);
    return () => {
      vivo = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", buscar);
    };
  }, []);

  return (
    <Link
      href="/dashboard"
      title={
        c.aoVivo
          ? "Cotação do dólar em tempo real (atualiza a cada 5 segundos)"
          : "Sem conexão com a cotação: mostrando a última salva"
      }
      className="vidro-escuro flex w-full items-center gap-2 rounded-2xl border-2 px-3 py-1.5 shadow-[2px_2px_0_var(--sombra)] backdrop-blur-sm"
    >
      <span aria-hidden className="text-xl leading-none">
        💵
      </span>
      <span className="leading-tight">
        <span className="flex items-center gap-1.5 text-[11px] font-bold opacity-80">
          Dólar agora
          {c.aoVivo && (
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold tracking-wide uppercase">
              <span aria-hidden className="relative flex size-1.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-ok opacity-75" />
                <span className="relative inline-flex size-1.5 rounded-full bg-ok" />
              </span>
              ao vivo
            </span>
          )}
        </span>
        <span
          className={`font-titulo text-lg leading-none font-extrabold tabular-nums transition-colors duration-700 ${mudou === "subiu" ? "text-falha" : mudou === "caiu" ? "text-ok" : ""}`}
        >
          R$ {c.valor.toFixed(2).replace(".", ",")}
        </span>
      </span>
      {c.variacao !== null && (
        <span
          className={`ml-auto rounded-full px-1.5 py-0.5 text-[11px] font-extrabold ${c.variacao <= 0 ? "bg-ok/25 text-ok" : "bg-falha/25 text-falha"}`}
        >
          {c.variacao > 0 ? "▲" : "▼"}{" "}
          {Math.abs(c.variacao).toFixed(2).replace(".", ",")}%
        </span>
      )}
    </Link>
  );
}
