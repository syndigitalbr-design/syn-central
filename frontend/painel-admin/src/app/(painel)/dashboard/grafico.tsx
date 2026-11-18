"use client";

import { useEffect, useRef, useState } from "react";
import { BarChart3, LineChart, AreaChart } from "lucide-react";
import type { Agrupamento, Ponto } from "@/lib/periodo";
import { reais } from "@/lib/formato";

type Metrica = "dinheiro" | "lucro" | "atendimento" | "recebidas";
type Tipo = "barras" | "linhas" | "area";
type Serie = { campo: keyof Ponto; nome: string; cor: string };

const METRICAS: Record<Metrica, { nome: string; dinheiro: boolean; series: Serie[] }> = {
  dinheiro: {
    nome: "Receita × despesas",
    dinheiro: true,
    series: [
      { campo: "receita", nome: "Receita", cor: "var(--serie-1)" },
      { campo: "despesa", nome: "Despesas", cor: "var(--serie-2)" },
    ],
  },
  lucro: { nome: "Lucro", dinheiro: true, series: [{ campo: "lucro", nome: "Lucro", cor: "var(--serie-1)" }] },
  atendimento: {
    nome: "Atendimento",
    dinheiro: false,
    series: [
      { campo: "recebidas", nome: "Recebidas", cor: "var(--serie-1)" },
      { campo: "respondidas", nome: "Respondidas", cor: "var(--serie-3)" },
      { campo: "agendamentos", nome: "Agendamentos", cor: "var(--serie-2)" },
    ],
  },
  recebidas: {
    nome: "Mensagens recebidas",
    dinheiro: false,
    series: [{ campo: "recebidas", nome: "Recebidas", cor: "var(--serie-1)" }],
  },
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function rotuloX(chave: string, g: Agrupamento) {
  if (g === "mes") return `${MESES[Number(chave.slice(5, 7)) - 1]}/${chave.slice(2, 4)}`;
  return `${chave.slice(8, 10)}/${chave.slice(5, 7)}`;
}

const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const formatarY = (v: number, dinheiro: boolean) => (dinheiro ? `R$ ${compacto.format(v / 100)}` : compacto.format(v));
const formatarValor = (v: number, dinheiro: boolean) => (dinheiro ? reais(v) : v.toLocaleString("pt-BR"));

/** Divisões "redondas" para o eixo. */
function divisoes(min: number, max: number, n = 4) {
  const amplitude = max - min || 1;
  const bruto = amplitude / n;
  const mag = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => amplitude / p <= n) ?? 10 * mag;
  const ini = Math.floor(min / passo) * passo;
  const fim = Math.ceil(max / passo) * passo;
  const r: number[] = [];
  for (let v = ini; v <= fim + passo / 2; v += passo) r.push(Math.round(v));
  return r;
}

const ALTURA = 280;
const M = { cima: 12, baixo: 28, esq: 64, dir: 12 };

export function GraficoInterativo({
  atual,
  anterior,
  agrupamento,
}: {
  atual: Ponto[];
  anterior: Ponto[];
  agrupamento: Agrupamento;
}) {
  const [metrica, setMetrica] = useState<Metrica>("dinheiro");
  const [tipo, setTipo] = useState<Tipo>("barras");
  const [comparar, setComparar] = useState(false);
  const [foco, setFoco] = useState<number | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(800);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const obs = new ResizeObserver(([e]) => setLargura(Math.max(320, Math.round(e.contentRect.width))));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const def = METRICAS[metrica];
  const unica = def.series.length === 1;
  const mostrarAnterior = comparar && unica;
  const valores = (pts: Ponto[], s: Serie) => pts.map((p) => p[s.campo] as number);

  const todos = [
    ...def.series.flatMap((s) => valores(atual, s)),
    ...(mostrarAnterior ? valores(anterior, def.series[0]) : []),
  ];
  const ticks = divisoes(Math.min(0, ...todos), Math.max(0, ...todos));
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const W = largura;
  const iw = W - M.esq - M.dir;
  const ih = ALTURA - M.cima - M.baixo;
  const n = atual.length;
  const slot = iw / Math.max(1, n);
  const y = (v: number) => M.cima + ih - ((v - yMin) / (yMax - yMin || 1)) * ih;
  const xCentro = (i: number) => M.esq + slot * i + slot / 2;
  const cadaRotulo = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 70))));
  const vazio = todos.every((v) => v === 0);

  const linha = (vals: number[]) => vals.map((v, i) => `${xCentro(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");

  const botao = (ativo: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-sm font-bold transition-colors ${
      ativo
        ? "border-contorno bg-acao text-acao-texto shadow-[2px_2px_0_var(--sombra)]"
        : "border-transparent text-tinta-suave hover:border-linha-forte hover:bg-superficie-2 hover:text-tinta"
    }`;

  return (
    <div>
      {/* controles do gráfico, numa linha */}
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="O que mostrar">
          {(Object.keys(METRICAS) as Metrica[]).map((k) => (
            <button key={k} type="button" className={botao(metrica === k)} onClick={() => setMetrica(k)} aria-pressed={metrica === k}>
              {METRICAS[k].nome}
            </button>
          ))}
        </div>
        <div className="flex gap-1" role="group" aria-label="Tipo de gráfico">
          {(
            [
              ["barras", BarChart3, "Barras"],
              ["linhas", LineChart, "Linhas"],
              ["area", AreaChart, "Área"],
            ] as const
          ).map(([k, Icone, nome]) => (
            <button key={k} type="button" title={nome} className={botao(tipo === k)} onClick={() => setTipo(k)} aria-pressed={tipo === k}>
              <Icone aria-hidden className="size-4" />
              <span className="sr-only">{nome}</span>
            </button>
          ))}
        </div>
        <label className={`flex items-center gap-2 text-sm font-bold ${unica ? "cursor-pointer" : "opacity-50"}`}>
          <input
            type="checkbox"
            checked={comparar}
            disabled={!unica}
            onChange={(e) => setComparar(e.target.checked)}
            className="size-4 accent-[var(--acao)]"
          />
          Comparar com período anterior
        </label>
      </div>

      {/* legenda */}
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {def.series.map((s) => (
          <span key={s.campo} className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded-sm border border-contorno" style={{ background: s.cor }} aria-hidden />
            {s.nome}
          </span>
        ))}
        {mostrarAnterior && (
          <span className="inline-flex items-center gap-1.5 text-tinta-suave">
            <svg width="18" height="4" aria-hidden>
              <line x1="0" x2="18" y1="2" y2="2" stroke="currentColor" strokeWidth="2" strokeDasharray="4 3" />
            </svg>
            Período anterior
          </span>
        )}
      </div>

      <div ref={caixa} className="relative" onMouseLeave={() => setFoco(null)}>
        {vazio ? (
          <p className="grid place-items-center text-tinta-suave" style={{ height: ALTURA }}>
            Nada registrado neste período.
          </p>
        ) : (
          <svg
            width={W}
            height={ALTURA}
            role="img"
            aria-label={`${def.nome} por ${agrupamento}`}
            onMouseMove={(e) => {
              const x = e.clientX - e.currentTarget.getBoundingClientRect().left - M.esq;
              setFoco(Math.min(n - 1, Math.max(0, Math.floor(x / slot))));
            }}
          >
            {/* grade e eixo Y */}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.esq} x2={W - M.dir} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-tinta-suave" : "stroke-linha"} strokeWidth={t === 0 ? 1.5 : 1} />
                <text x={M.esq - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-tinta-suave text-[11px]">
                  {formatarY(t, def.dinheiro)}
                </text>
              </g>
            ))}

            {/* foco do mouse */}
            {foco !== null && (
              <rect x={M.esq + slot * foco} y={M.cima} width={slot} height={ih} className="fill-superficie-2" />
            )}

            {/* período anterior (tracejado) */}
            {mostrarAnterior && (
              <polyline
                points={linha(valores(anterior, def.series[0]).slice(0, n))}
                fill="none"
                className="stroke-tinta-suave"
                strokeWidth="2"
                strokeDasharray="5 4"
              />
            )}

            {/* séries */}
            {tipo === "barras"
              ? def.series.map((s, si) => {
                  const larguraBarra = Math.max(2, (slot * 0.72) / def.series.length - 2);
                  return valores(atual, s).map((v, i) => {
                    const x = M.esq + slot * i + slot * 0.14 + si * (larguraBarra + 2);
                    const y0 = y(0);
                    const y1 = y(v);
                    const neg = metrica === "lucro" && v < 0;
                    return (
                      <rect
                        key={`${s.campo}-${i}`}
                        x={x}
                        y={Math.min(y0, y1)}
                        width={larguraBarra}
                        height={Math.max(v === 0 ? 0 : 1, Math.abs(y1 - y0))}
                        rx={Math.min(4, larguraBarra / 2)}
                        style={{ fill: neg ? "var(--grafico-neg)" : s.cor }}
                        className="stroke-[var(--superficie)]"
                        strokeWidth="1"
                      />
                    );
                  });
                })
              : def.series.map((s) => {
                  const vals = valores(atual, s);
                  return (
                    <g key={s.campo}>
                      {tipo === "area" && (
                        <polygon
                          points={`${xCentro(0)},${y(0)} ${linha(vals)} ${xCentro(n - 1)},${y(0)}`}
                          style={{ fill: s.cor }}
                          opacity={0.22}
                        />
                      )}
                      <polyline points={linha(vals)} fill="none" style={{ stroke: s.cor }} strokeWidth="2.5" strokeLinejoin="round" />
                      {foco !== null && (
                        <circle cx={xCentro(foco)} cy={y(vals[foco])} r="5" style={{ fill: s.cor }} className="stroke-[var(--superficie)]" strokeWidth="2" />
                      )}
                    </g>
                  );
                })}

            {/* eixo X */}
            {atual.map((p, i) =>
              i % cadaRotulo === 0 ? (
                <text key={p.chave} x={xCentro(i)} y={ALTURA - 8} textAnchor="middle" className="fill-tinta-suave text-[11px]">
                  {rotuloX(p.chave, agrupamento)}
                </text>
              ) : null,
            )}
          </svg>
        )}

        {/* dica do mouse */}
        {foco !== null && !vazio && (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-44 rounded-xl border-2 border-contorno bg-superficie px-3 py-2 text-sm shadow-[3px_3px_0_var(--sombra)]"
            style={xCentro(foco) > W / 2 ? { right: W - xCentro(foco) + 12 } : { left: xCentro(foco) + 12 }}
          >
            <p className="mb-1 font-bold">
              {agrupamento === "semana" ? "Semana de " : ""}
              {rotuloX(atual[foco].chave, agrupamento)}
            </p>
            {def.series.map((s) => (
              <p key={s.campo} className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm" style={{ background: s.cor }} aria-hidden />
                  {s.nome}
                </span>
                <strong className="tabular-nums">{formatarValor(atual[foco][s.campo] as number, def.dinheiro)}</strong>
              </p>
            ))}
            {mostrarAnterior && anterior[foco] && (
              <p className="flex justify-between gap-4 text-tinta-suave">
                <span>Período anterior</span>
                <span className="tabular-nums">{formatarValor(anterior[foco][def.series[0].campo] as number, def.dinheiro)}</span>
              </p>
            )}
          </div>
        )}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-bold text-tinta-suave hover:text-tinta">Ver em tabela</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full min-w-[420px] text-left tabular-nums">
            <thead className="sticky top-0 bg-superficie text-tinta-suave">
              <tr>
                <th className="py-1.5 font-bold">Quando</th>
                {def.series.map((s) => (
                  <th key={s.campo} className="py-1.5 text-right font-bold">{s.nome}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {atual.map((p) => (
                <tr key={p.chave}>
                  <td className="py-1.5">{rotuloX(p.chave, agrupamento)}</td>
                  {def.series.map((s) => (
                    <td key={s.campo} className="py-1.5 text-right">{formatarValor(p[s.campo] as number, def.dinheiro)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
