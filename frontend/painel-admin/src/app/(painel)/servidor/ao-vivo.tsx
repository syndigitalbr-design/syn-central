"use client";

import { useEffect, useRef, useState } from "react";
import { Aviso, Sinal } from "@/components/ui";
import type { SaudeServico } from "@/lib/saude";

const INTERVALO_MS = 1_000;
const HISTORICO = 24;

/** Cor do tempo de resposta: rápido, ok, lento. */
function corMs(ms: number, ok: boolean) {
  if (!ok) return "text-falha";
  if (ms < 400) return "text-ok";
  if (ms < 1200) return "text-atencao";
  return "text-falha";
}

/** Pergunta ao painel a cada 1 s (só com a aba visível) e mostra os últimos resultados. */
export function ServidorAoVivo({ inicial }: { inicial: SaudeServico[] }) {
  const [servicos, setServicos] = useState(inicial);
  const [historico, setHistorico] = useState<Record<string, boolean[]>>(() =>
    Object.fromEntries(inicial.map((s) => [s.nome, [s.ok]])),
  );
  const [erro, setErro] = useState<string | null>(null);
  const [ultima, setUltima] = useState(() => new Date());
  const ativo = useRef(true);

  useEffect(() => {
    ativo.current = true;
    let timer: ReturnType<typeof setTimeout>;

    const ciclo = async () => {
      if (document.hidden) {
        timer = setTimeout(ciclo, INTERVALO_MS);
        return;
      }
      try {
        const r = await fetch("/api/servidor", { cache: "no-store" });
        if (r.status === 401) {
          setErro("Sua sessão expirou. Recarregue a página e entre de novo.");
          return; // para de atualizar
        }
        const dados = (await r.json()) as SaudeServico[];
        if (!ativo.current) return;
        setServicos(dados);
        setHistorico((h) =>
          Object.fromEntries(dados.map((s) => [s.nome, [...(h[s.nome] ?? []), s.ok].slice(-HISTORICO)])),
        );
        setUltima(new Date());
        setErro(null);
      } catch {
        setErro("Sem conexão com o painel. Tentando de novo…");
      }
      if (ativo.current) timer = setTimeout(ciclo, INTERVALO_MS);
    };

    timer = setTimeout(ciclo, INTERVALO_MS);
    return () => {
      ativo.current = false;
      clearTimeout(timer);
    };
  }, []);

  const fora = servicos.filter((s) => !s.ok).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-bold">
          {fora === 0
            ? "Tudo funcionando 🎉"
            : `${fora} ${fora === 1 ? "serviço não está respondendo" : "serviços não estão respondendo"}`}
        </p>
        <p className="flex items-center gap-2 text-sm text-tinta-suave" aria-live="off">
          <span className="lampada-viva size-2.5 rounded-full border-2 border-contorno bg-ok" aria-hidden />
          Ao vivo, última verificação às {ultima.toLocaleTimeString("pt-BR")}
        </p>
      </div>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {servicos.map((s) => (
          <li key={s.nome} className="cartao flex flex-col gap-3 p-5 transition-transform hover:-translate-y-0.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-extrabold">{s.nome}</h2>
                <p className="text-sm text-tinta-suave">{s.descricao}</p>
              </div>
              <Sinal estado={s.ok ? "ok" : "falha"} rotulo={s.ok ? "No ar" : "Fora"} viva />
            </div>

            <p className={`font-titulo text-5xl leading-none font-extrabold tabular-nums ${corMs(s.ms, s.ok)}`}>
              {s.ms}
              <span className="ml-1 text-xl text-tinta-suave">ms</span>
            </p>
            <p className="text-sm text-tinta-suave">{s.detalhe}</p>

            <div className="mt-auto flex gap-1" title="Últimas verificações (a mais nova à direita)">
              {(historico[s.nome] ?? []).map((ok, i) => (
                <span
                  key={i}
                  aria-hidden
                  className={`h-4 flex-1 rounded-full border border-contorno ${ok ? "bg-ok" : "bg-falha"}`}
                />
              ))}
            </div>
          </li>
        ))}
      </ul>

      <p className="text-sm text-tinta-suave">
        O tempo em ms é quanto cada serviço demora para responder. Verde é rápido, amarelo é lento e vermelho
        indica problema. Uso de memória e disco fica no Easypanel.
      </p>
    </div>
  );
}
