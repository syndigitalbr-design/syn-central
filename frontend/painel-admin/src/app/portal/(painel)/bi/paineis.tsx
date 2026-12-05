import type { ReactNode } from "react";
import type { dashboardCliente } from "@/lib/cliente/dados";
import type { Relatorio } from "@/lib/cliente/relatorio";
import { BarraPartes, Barras, GraficoLinhas, Legenda, MapaCalor, type Serie } from "./graficos";

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const curto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const num = (n: number) => n.toLocaleString("pt-BR");
/** 8 s, 2 min, 1 h 20 min */
function duracao(s: number | null) {
  if (s === null) return "—";
  if (s < 60) return `${Math.round(s)} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h${min % 60 ? ` ${min % 60} min` : ""}`;
}

const SERIES: Serie[] = [
  { chave: "recebidas", nome: "Recebidas", cor: "var(--serie-1)" },
  { chave: "ia", nome: "Respostas da IA", cor: "var(--serie-2)" },
  { chave: "equipe", nome: "Respostas da equipe", cor: "var(--serie-3)" },
];

const Bloco = ({ titulo, sub, children, className = "" }: { titulo: string; sub?: string; children: ReactNode; className?: string }) => (
  <section className={`cartao min-w-0 p-5 ${className}`}>
    <h2 className="text-[15px] font-semibold text-tinta">{titulo}</h2>
    {sub && <p className="mt-0.5 text-[13px] text-tinta-suave">{sub}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

/**
 * OS GRÁFICOS DO PERÍODO (antigos "Painéis de BI", 04/12/2026: agora ficam embaixo dos Relatórios, numa
 * página só). Regra única de "respostas": cada mensagem enviada pela IA ou pela equipe conta 1 (a mesma
 * dos Relatórios e do Início).
 */
export function PaineisDoPeriodo({ r, painel }: { r: Relatorio; painel: Awaited<ReturnType<typeof dashboardCliente>> }) {
  const semResposta = Math.max(0, r.conversas - r.soIa - r.conversasComEquipe);
  const totais = { recebidas: r.recebidas, ia: r.daIa, equipe: r.daEquipe };
  const pico = r.porHora.indexOf(Math.max(...r.porHora));
  const diaPico = r.porSemana.indexOf(Math.max(...r.porSemana));
  return (
    <>
      <Bloco titulo="Evolução dia a dia" sub="Mensagens que chegaram e quem respondeu. Passe o mouse para ver os números de cada dia.">
        {r.recebidas === 0 ? (
          <p className="text-sm text-tinta-suave">Nenhuma mensagem no período.</p>
        ) : (
          <>
            <div className="mb-4">
              <Legenda series={SERIES} totais={totais} />
            </div>
            <GraficoLinhas dias={painel.dias} series={SERIES} />
          </>
        )}
      </Bloco>

      <div className="grid gap-4 lg:grid-cols-2">
        <Bloco titulo="Quem cuidou das conversas" sub={r.conversas ? `${num(r.conversas)} conversas no período.` : "Nenhuma conversa no período."}>
          <BarraPartes
            partes={[
              { nome: "Só a IA", valor: r.soIa, cor: "var(--serie-2)", detalhe: "a IA resolveu sem ninguém da equipe" },
              { nome: "Com a sua equipe", valor: r.conversasComEquipe, cor: "var(--serie-3)", detalhe: "alguém da equipe respondeu" },
              { nome: "Ainda sem resposta", valor: semResposta, cor: "var(--trilho)" },
            ]}
          />
        </Bloco>
        <Bloco titulo="Velocidade de resposta" sub="Tempo em que metade das respostas já tinha saído.">
          {(() => {
            const ia = r.tempoIa.mediana;
            const eq = r.tempoEquipe.mediana;
            const maior = Math.max(ia ?? 0, eq ?? 0);
            const linha = (nome: string, v: number | null, n: number, cor: string) => (
              <div>
                <p className="mb-1.5 flex justify-between text-[13px]">
                  <span className="font-medium text-tinta">{nome}</span>
                  <span className="text-tinta-media tabular-nums">{v === null ? "sem respostas" : `${duracao(v)} · ${num(n)} ${n === 1 ? "resposta" : "respostas"}`}</span>
                </p>
                <div className="h-2.5 overflow-hidden rounded-[4px] bg-trilho">
                  <div className="h-full rounded-r-[4px]" style={{ width: `${v === null || !maior ? 0 : Math.max(2, (v / maior) * 100)}%`, background: cor }} />
                </div>
              </div>
            );
            return (
              <div className="space-y-4">
                {/* mesma contagem de respostas em todo o painel (04/12/2026): mensagens enviadas */}
                {linha("IA", ia, r.daIa, "var(--serie-2)")}
                {linha("Sua equipe", eq, r.daEquipe, "var(--serie-3)")}
                <p className="text-[13px] text-tinta-media">
                  {r.vezesMaisRapida !== null && r.vezesMaisRapida > 1
                    ? `A IA responde ${r.vezesMaisRapida >= 10 ? Math.round(r.vezesMaisRapida) : r.vezesMaisRapida.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} vezes mais rápido que a equipe.`
                    : "A comparação aparece com pelo menos 3 respostas de cada lado."}
                </p>
              </div>
            );
          })()}
        </Bloco>
      </div>

      {r.recebidas > 0 && (
        <>
          <Bloco titulo="Quando os clientes procuram você" sub="Mensagens recebidas por dia da semana e hora. Quanto mais forte, mais mensagens.">
            <MapaCalor mapa={r.mapa} cor="var(--serie-1)" />
          </Bloco>
          <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <Bloco titulo="Horas do dia" sub={`Pico às ${pico}h.`}>
              <Barras cor="var(--serie-1)" itens={r.porHora.map((n, h) => ({ rotulo: `${h}h`, valor: n, dica: `${h}h às ${h + 1}h: ${num(n)}`, mostrarRotulo: h % 3 === 0 }))} />
            </Bloco>
            <Bloco titulo="Dias da semana" sub={`Mais movimento: ${SEMANA[diaPico].toLowerCase()}.`}>
              <Barras cor="var(--serie-1)" itens={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ rotulo: SEMANA[d], valor: r.porSemana[d], dica: `${SEMANA[d]}: ${num(r.porSemana[d])}` }))} />
            </Bloco>
          </div>
        </>
      )}

      {r.recebidas > 0 && (
        <details className="cartao p-5">
          <summary className="cursor-pointer text-[14px] font-semibold text-tinta">Ver os números de cada dia em tabela</summary>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-[13px] tabular-nums">
              <thead className="text-left text-tinta-suave">
                <tr className="border-b border-linha">
                  <th className="py-2 font-medium">Dia</th>
                  {SERIES.map((s) => (
                    <th key={s.chave} className="py-2 text-right font-medium">
                      {s.nome}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-tinta">
                {painel.dias.map((d) => (
                  <tr key={d.dia} className="border-b border-linha last:border-0">
                    <td className="py-1.5">{curto(d.dia)}</td>
                    <td className="py-1.5 text-right">{num(d.recebidas)}</td>
                    <td className="py-1.5 text-right">{num(d.ia)}</td>
                    <td className="py-1.5 text-right">{num(d.equipe)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </>
  );
}
