import type { ReactNode } from "react";

/**
 * GRÁFICOS DOS PAINÉIS DE BI (02/12/2026). Tudo desenhado no servidor (sem biblioteca de gráficos e
 * sem JavaScript no navegador): o "passar o mouse" é só CSS (group-hover / group-focus).
 *
 * Cores das séries: --serie-1 (azul, mensagens recebidas), --serie-2 (verde-água, IA) e --serie-3
 * (laranja, sua equipe), definidas em globals.css para o tema claro e o escuro. A paleta passou no
 * validador de daltonismo; no claro, verde-água e laranja têm pouco contraste com o branco, por isso
 * todo gráfico tem legenda e a página tem a tabela com os números.
 */

export type Serie = { chave: string; nome: string; cor: string };

/** Arredonda o topo do eixo para 1, 2 ou 5 × 10ⁿ (10, 20, 50, 100…). */
export function teto(n: number) {
  if (n <= 4) return 4;
  const base = 10 ** Math.floor(Math.log10(n));
  return ([1, 2, 5, 10].map((m) => m * base).find((v) => v >= n) ?? 10 * base);
}

const curto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const num = (n: number) => n.toLocaleString("pt-BR");

export function Legenda({ series, totais }: { series: Serie[]; totais?: Record<string, number> }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-tinta-media">
      {series.map((s) => (
        <li key={s.chave} className="flex items-center gap-2">
          <span aria-hidden className="h-[3px] w-4 rounded-full" style={{ background: s.cor }} />
          {s.nome}
          {totais && <b className="font-semibold text-tinta tabular-nums">{num(totais[s.chave] ?? 0)}</b>}
        </li>
      ))}
    </ul>
  );
}

/** Linhas por dia (uma por série), com a linha de mira e a caixinha dos números ao passar o mouse. */
export function GraficoLinhas({ dias, series }: { dias: ({ dia: string } & Record<string, number | string>)[]; series: Serie[] }) {
  const n = dias.length;
  const valor = (d: (typeof dias)[number], k: string) => Number(d[k] ?? 0);
  const max = teto(Math.max(0, ...dias.flatMap((d) => series.map((s) => valor(d, s.chave)))));
  const x = (i: number) => ((i + 0.5) / n) * 100;
  const y = (v: number) => 100 - (v / max) * 100;
  const passo = Math.max(1, Math.ceil(n / 7));
  return (
    <div>
      <div className="relative ml-9 h-56">
        {/* grade: 0, metade e topo */}
        {[0, 0.5, 1].map((f) => (
          <div key={f} aria-hidden className="absolute inset-x-0 border-t border-linha" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute -top-2 right-full mr-2 text-[11px] text-tinta-suave tabular-nums">{num(Math.round(max * f))}</span>
          </div>
        ))}
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          {series.map((s) => (
            <polyline
              key={s.chave}
              points={dias.map((d, i) => `${x(i)},${y(valor(d, s.chave))}`).join(" ")}
              fill="none"
              stroke={s.cor}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {/* uma faixa por dia: ao passar o mouse, linha de mira + pontos + números */}
        <div className="absolute inset-0 flex" role="list" aria-label="Números por dia">
          {dias.map((d, i) => (
            <div
              key={d.dia}
              role="listitem"
              tabIndex={0}
              aria-label={`${curto(d.dia)}: ${series.map((s) => `${s.nome} ${valor(d, s.chave)}`).join(", ")}`}
              className="group relative h-full min-w-0 flex-1 outline-none"
            >
              <span aria-hidden className="absolute inset-y-0 left-1/2 hidden w-px bg-linha-forte group-hover:block group-focus:block" />
              {series.map((s) => (
                <span
                  key={s.chave}
                  aria-hidden
                  className="absolute left-1/2 hidden size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-superficie group-hover:block group-focus:block"
                  style={{ bottom: `${(valor(d, s.chave) / max) * 100}%`, background: s.cor }}
                />
              ))}
              <div
                className={`pointer-events-none absolute top-0 z-10 hidden min-w-36 rounded-lg border border-linha bg-superficie px-3 py-2 text-[12px] shadow-lg group-hover:block group-focus:block ${i < n / 2 ? "left-1/2 ml-2" : "right-1/2 mr-2"}`}
              >
                <p className="mb-1 font-semibold text-tinta">{curto(d.dia)}</p>
                {series.map((s) => (
                  <p key={s.chave} className="flex items-center justify-between gap-4 text-tinta-media">
                    <span className="flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ background: s.cor }} />
                      {s.nome}
                    </span>
                    <b className="text-tinta tabular-nums">{num(valor(d, s.chave))}</b>
                  </p>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className="mt-1.5 ml-9 flex text-[11px] text-tinta-suave tabular-nums">
        {dias.map((d, i) => (
          <span key={d.dia} className="min-w-0 flex-1 text-center whitespace-nowrap">
            {i % passo === 0 ? curto(d.dia) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Barras de uma série só (horas do dia, dias da semana), com o número ao passar o mouse. */
export function Barras({ itens, cor, altura = "h-28" }: { itens: { rotulo: string; valor: number; dica: string; mostrarRotulo?: boolean }[]; cor: string; altura?: string }) {
  const max = Math.max(1, ...itens.map((x) => x.valor));
  return (
    <>
      <div className={`flex ${altura} items-end gap-[2px] border-b border-linha`} role="list">
        {itens.map((x, i) => (
          <div key={i} role="listitem" aria-label={x.dica} tabIndex={0} className="group relative flex h-full min-w-0 flex-1 items-end outline-none">
            <div className="w-full rounded-t-[4px] transition group-hover:opacity-75 group-focus:opacity-75" style={{ background: cor, height: x.valor ? `${Math.max(3, (x.valor / max) * 100)}%` : 0 }} />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md bg-tinta px-2 py-1 text-xs whitespace-nowrap text-superficie group-hover:block group-focus:block">{x.dica}</span>
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-1 flex gap-[2px] text-[11px] text-tinta-suave tabular-nums">
        {itens.map((x, i) => (
          <span key={i} className="min-w-0 flex-1 text-center whitespace-nowrap">
            {x.mostrarRotulo === false ? "" : x.rotulo}
          </span>
        ))}
      </div>
    </>
  );
}

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** Mapa de calor dia da semana × hora: uma cor só, mais forte = mais mensagens. */
export function MapaCalor({ mapa, cor }: { mapa: number[][]; cor: string }) {
  const max = Math.max(1, ...mapa.flat());
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] table-fixed border-separate border-spacing-[2px] text-[11px] text-tinta-suave">
        <colgroup>
          <col className="w-9" />
          <col span={24} />
        </colgroup>
        <tbody>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <tr key={d}>
              <th scope="row" className="w-9 pr-1 text-left font-normal">
                {SEMANA[d]}
              </th>
              {mapa[d].map((v, h) => (
                <td key={h} title={`${SEMANA[d]}, ${h}h: ${num(v)} ${v === 1 ? "mensagem" : "mensagens"}`} className="relative h-6 rounded-[3px] bg-superficie-2">
                  {v > 0 && <span className="absolute inset-0 rounded-[3px]" style={{ background: cor, opacity: 0.15 + 0.85 * (v / max) }} />}
                  <span className="sr-only">{v}</span>
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <td />
            {Array.from({ length: 24 }, (_, h) => (
              <td key={h} className="whitespace-nowrap">
                {h % 3 === 0 ? `${h}h` : ""}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="mt-2 flex items-center gap-2 text-[11.5px] text-tinta-suave">
        Menos
        {[0.15, 0.4, 0.65, 1].map((o) => (
          <span key={o} aria-hidden className="size-3 rounded-[3px]" style={{ background: cor, opacity: o }} />
        ))}
        Mais
      </p>
    </div>
  );
}

/** Uma barra de 100% dividida em partes (com 2px de folga entre elas) + a lista com número e %. */
export function BarraPartes({ partes }: { partes: { nome: string; valor: number; cor: string; detalhe?: ReactNode }[] }) {
  const total = partes.reduce((a, p) => a + p.valor, 0);
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);
  return (
    <div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-[4px] bg-trilho">
        {partes
          .filter((p) => p.valor > 0)
          .map((p) => (
            <div key={p.nome} title={`${p.nome}: ${num(p.valor)} (${pct(p.valor)}%)`} className="h-full first:rounded-l-[4px] last:rounded-r-[4px]" style={{ width: `${(p.valor / Math.max(1, total)) * 100}%`, background: p.cor }} />
          ))}
      </div>
      <ul className="mt-4 space-y-2.5 text-[13px]">
        {partes.map((p) => (
          <li key={p.nome} className="flex items-start gap-2.5">
            <span aria-hidden className="mt-1 size-2.5 shrink-0 rounded-sm" style={{ background: p.cor }} />
            <span className="min-w-0 flex-1 text-tinta-media">
              {p.nome}
              {p.detalhe && <span className="block text-[12px] text-tinta-suave">{p.detalhe}</span>}
            </span>
            <span className="text-right text-tinta-media tabular-nums">
              <b className="text-tinta">{num(p.valor)}</b> · {pct(p.valor)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
