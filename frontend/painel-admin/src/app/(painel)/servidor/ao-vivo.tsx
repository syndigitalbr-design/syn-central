"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Aviso, Sinal } from "@/components/ui";
import type { SaudeServico, Servico } from "@/lib/saude";

const INTERVALO_MS = 1_000;
/** Quantas medições a linha guarda (≈ 1 minuto). Tamanho fixo: não cresce. */
const JANELA = 60;

function corMs(ms: number, ok: boolean) {
  if (!ok) return "text-falha";
  if (ms < 400) return "text-ok";
  if (ms < 1200) return "text-atencao";
  return "text-falha";
}

/** Linha do tempo de resposta (último minuto), sempre do mesmo tamanho. */
function LinhaMs({ valores }: { valores: (number | null)[] }) {
  const L = 240;
  const A = 44;
  const max = Math.max(200, ...valores.map((v) => v ?? 0));
  const passo = L / (JANELA - 1);
  // alinha à direita: a medição mais nova fica sempre na ponta direita
  const inicio = JANELA - valores.length;
  const pontos = valores
    .map((v, i) => (v === null ? null : `${((inicio + i) * passo).toFixed(1)},${(A - 3 - (v / max) * (A - 6)).toFixed(1)}`))
    .filter(Boolean)
    .join(" ");
  const falhas = valores
    .map((v, i) => (v === null ? (inicio + i) * passo : null))
    .filter((x): x is number => x !== null);
  return (
    <svg viewBox={`0 0 ${L} ${A}`} className="h-11 w-full" preserveAspectRatio="none" aria-hidden>
      <line x1="0" x2={L} y1={A - 1} y2={A - 1} className="stroke-linha" strokeWidth="1" />
      {falhas.map((x) => (
        <rect key={x} x={x - 1.5} y="0" width="3" height={A} className="fill-falha/40" />
      ))}
      {pontos && (
        <polyline
          points={pontos}
          fill="none"
          className="stroke-secundaria"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

/** Pergunta ao painel a cada 1 s (só com a aba visível). */
export function ServidorAoVivo({ servicos: lista }: { servicos: Servico[] }) {
  const [servicos, setServicos] = useState<SaudeServico[] | null>(null);
  const [historico, setHistorico] = useState<Record<string, (number | null)[]>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [ultima, setUltima] = useState<string>("");

  useEffect(() => {
    let ativo = true;
    let timer: ReturnType<typeof setTimeout>;
    const ciclo = async () => {
      if (!document.hidden) {
        try {
          const r = await fetch("/api/servidor", { cache: "no-store" });
          if (r.status === 401) {
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarrega tudo de propósito ao expirar
            window.location.href = "/entrar"; // sessão expirou: volta para o login
            return;
          }
          const dados = (await r.json()) as SaudeServico[];
          if (!ativo) return;
          setServicos(dados);
          setHistorico((h) =>
            Object.fromEntries(
              dados.map((s) => [s.nome, [...(h[s.nome] ?? []), s.ok ? s.ms : null].slice(-JANELA)]),
            ),
          );
          setUltima(new Date().toLocaleTimeString("pt-BR"));
          setErro(null);
        } catch {
          setErro("Sem conexão com o painel. Tentando de novo…");
        }
      }
      if (ativo) timer = setTimeout(ciclo, INTERVALO_MS);
    };
    ciclo();
    return () => {
      ativo = false;
      clearTimeout(timer);
    };
  }, []);

  const fora = servicos?.filter((s) => !s.ok).length ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-bold">
          {!servicos
            ? "Verificando…"
            : fora === 0
              ? "Tudo funcionando 🎉"
              : `${fora} ${fora === 1 ? "serviço não está respondendo" : "serviços não estão respondendo"}`}
        </p>
        {ultima && (
          <p className="flex items-center gap-2 text-sm text-tinta-suave">
            <span className="lampada-viva size-2.5 rounded-full border-2 border-contorno bg-ok" aria-hidden />
            Ao vivo, última verificação às {ultima}
          </p>
        )}
      </div>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {lista.map((base) => {
          const s = servicos?.find((x) => x.nome === base.nome);
          return (
            <li key={base.nome} className="cartao flex flex-col gap-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold">{base.nome}</h2>
                  <p className="text-sm text-tinta-suave">{base.descricao}</p>
                </div>
                {s ? (
                  <Sinal estado={s.ok ? "ok" : "falha"} rotulo={s.ok ? "No ar" : "Fora"} viva />
                ) : (
                  <Sinal estado="apagado" rotulo="…" />
                )}
              </div>
              <p className={`font-titulo text-4xl leading-none font-extrabold tabular-nums ${s ? corMs(s.ms, s.ok) : "text-tinta-suave"}`}>
                {s ? s.ms : "—"}
                <span className="ml-1 text-lg text-tinta-suave">ms</span>
              </p>
              <p className="text-sm text-tinta-suave">{s?.detalhe ?? "Verificando…"}</p>
              <LinhaMs valores={historico[base.nome] ?? []} />
              {base.site && (
                <a
                  href={base.site}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center justify-center gap-1.5 self-start rounded-full border-2 border-contorno bg-acao px-3 py-1 text-sm font-bold text-[#211d3a] shadow-[2px_2px_0_var(--sombra)] transition-transform hover:-translate-y-0.5"
                >
                  Abrir {base.nome} <ExternalLink aria-hidden className="size-3.5" strokeWidth={2.5} />
                </a>
              )}
            </li>
          );
        })}
      </ul>

      <p className="text-sm text-tinta-suave">
        A linha mostra o tempo de resposta do último minuto; faixa vermelha é um momento fora do ar. Verde é
        rápido, amarelo é lento e vermelho indica problema. Uso de memória e disco fica no Easypanel.
      </p>
    </div>
  );
}
