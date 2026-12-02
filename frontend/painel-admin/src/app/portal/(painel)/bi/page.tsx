import Link from "next/link";
import type { ReactNode } from "react";
import { db } from "@/db";
import { dataParaDia } from "@/lib/agenda-datas";
import { exigirCliente } from "@/lib/cliente/sessao";
import { dashboardCliente, periodoCliente } from "@/lib/cliente/dados";
import { funilCliente } from "@/lib/cliente/crm";
import { MINUTOS_POR_RESPOSTA, travadoSemWhatsapp } from "@/lib/cliente/recursos";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { temAcesso } from "@/lib/cliente/planos";
import { relatorioCompleto, variacao } from "@/lib/cliente/relatorio";
import { reais } from "@/lib/formato";
import { RecursoBloqueado, WhatsappPrimeiro } from "../trava";
import { BarraPartes, Barras, GraficoLinhas, Legenda, MapaCalor, type Serie } from "./graficos";

const PERIODOS: [string, string][] = [
  ["7dias", "7 dias"],
  ["30dias", "30 dias"],
  ["mes", "Este mês"],
];
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const curto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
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

/** Um indicador: nome, número grande e a variação contra o período anterior do mesmo tamanho. */
function Indicador({ nome, valor, detalhe, muda, unidade = "%", menorMelhor = false }: { nome: string; valor: string; detalhe?: string; muda?: number | null; unidade?: string; menorMelhor?: boolean }) {
  const bom = muda != null && (menorMelhor ? muda < 0 : muda > 0);
  return (
    <div className="bg-superficie px-5 py-4">
      <dt className="text-[13px] text-tinta-media">{nome}</dt>
      <dd className="mt-1.5 flex items-baseline gap-2">
        <span className="text-[26px] leading-none font-semibold tracking-tight text-tinta tabular-nums">{valor}</span>
        {muda != null && muda !== 0 && (
          <span className={`text-[12.5px] font-semibold tabular-nums ${bom ? "text-verde-suave" : "text-laranja-suave"}`} title="Comparado ao período anterior do mesmo tamanho">
            {muda > 0 ? "▲" : "▼"} {Math.abs(muda)}
            {unidade}
          </span>
        )}
      </dd>
      {detalhe && <dd className="mt-1.5 text-[12px] leading-snug text-tinta-suave">{detalhe}</dd>}
    </div>
  );
}

const Bloco = ({ titulo, sub, children, className = "" }: { titulo: string; sub?: string; children: ReactNode; className?: string }) => (
  <section className={`cartao min-w-0 p-5 ${className}`}>
    <h2 className="text-[15px] font-semibold text-tinta">{titulo}</h2>
    {sub && <p className="mt-0.5 text-[13px] text-tinta-suave">{sub}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

/**
 * PAINÉIS DE INTELIGÊNCIA DE NEGÓCIOS (BI) do painel do cliente (02/12/2026, pedido do Breno: é o que
 * os planos PRO e ELITE prometem no site). Os mesmos números verdadeiros dos Relatórios (contados das
 * mensagens gravadas), mostrados como painéis: indicadores com a variação, evolução dia a dia (IA x
 * equipe), quem cuidou das conversas, mapa de dias e horários e, no ELITE, o funil do CRM em reais.
 * START vê o convite para mudar de plano.
 */
export default async function PaineisBi({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const banco = await db();
  const cfg = await configuracaoCliente(banco, c.clinicaId);
  if (travadoSemWhatsapp(cfg, c.admin)) return <WhatsappPrimeiro oQue="os painéis de BI" clinicaNome={c.clinicaNome} />;
  if (!temAcesso(cfg?.plano, "bi")) return <RecursoBloqueado recurso="bi" planoAtual={cfg?.plano} clinicaNome={c.clinicaNome} />;

  const sp = await searchParams;
  const nomePeriodo = texto(sp.periodo) === "hoje" ? "30dias" : texto(sp.periodo) || "30dias";
  const p = periodoCliente(nomePeriodo, dataParaDia(new Date()), texto(sp.de), texto(sp.ate));
  const comCrm = temAcesso(cfg?.plano, "crm");
  const [r, painel, funil] = await Promise.all([relatorioCompleto(banco, c.clinicaId, p), dashboardCliente(banco, c.clinicaId, p), comCrm ? funilCliente(banco, c.clinicaId) : null]);
  const a = r.anterior;
  const horasAntes = Math.round(((a.daIa * MINUTOS_POR_RESPOSTA) / 60) * 10) / 10;
  const taxaIa = pct(r.soIa, r.conversas);
  const taxaIaMuda = r.conversas >= 5 && a.conversas >= 5 ? taxaIa - pct(a.soIa, a.conversas) : null;
  const semResposta = Math.max(0, r.conversas - r.soIa - r.conversasComEquipe);
  const totais = { recebidas: r.recebidas, ia: r.daIa, equipe: r.daEquipe };
  const campo = "rounded-lg border border-linha-forte bg-superficie px-3 py-1.5 text-[13px] text-tinta";
  const pico = r.porHora.indexOf(Math.max(...r.porHora));
  const diaPico = r.porSemana.indexOf(Math.max(...r.porSemana));

  return (
    <div className="mx-auto w-full max-w-[1180px] space-y-4 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta">Painéis de BI</h1>
          <p className="text-[13px] text-tinta-suave">{p.rotulo}. As setas comparam com o período anterior do mesmo tamanho.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Período" className="flex gap-1 rounded-lg border border-linha bg-superficie p-1">
            {PERIODOS.map(([v, nome]) => (
              <Link key={v} href={`/bi?periodo=${v}`} aria-current={p.nome === v ? "page" : undefined} className={`rounded-md px-3 py-1.5 text-[13px] ${p.nome === v ? "bg-marca font-medium text-white" : "text-tinta-media hover:bg-realce"}`}>
                {nome}
              </Link>
            ))}
          </nav>
          <form method="get" className="flex items-center gap-1.5">
            <input type="hidden" name="periodo" value="personalizado" />
            <input type="date" name="de" defaultValue={p.de} aria-label="De" className={`${campo} min-w-0`} />
            <input type="date" name="ate" defaultValue={p.ate} aria-label="Até" className={`${campo} min-w-0`} />
            <button type="submit" className={`${campo} font-medium hover:bg-realce`}>
              Ver
            </button>
          </form>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-linha bg-linha lg:grid-cols-4">
        <Indicador nome="Conversas" valor={num(r.conversas)} detalhe={`${num(r.pessoas)} ${r.pessoas === 1 ? "pessoa" : "pessoas"}`} muda={variacao(r.conversas, a.conversas)} />
        <Indicador nome="Mensagens recebidas" valor={num(r.recebidas)} muda={variacao(r.recebidas, a.recebidas)} />
        <Indicador nome="Contatos novos" valor={num(r.contatosNovos)} muda={variacao(r.contatosNovos, a.contatosNovos)} />
        <Indicador nome="Horários marcados" valor={num(r.agendamentos)} detalhe="pela IA, na conversa" muda={variacao(r.agendamentos, a.agendamentos)} />
        <Indicador nome="Resolvidas só pela IA" valor={`${taxaIa}%`} detalhe={`${num(r.soIa)} de ${num(r.conversas)} conversas`} muda={taxaIaMuda} unidade=" pts" />
        <Indicador nome="Tempo economizado" valor={`${num(r.horasEconomizadas)} h`} detalhe={`estimativa de ${MINUTOS_POR_RESPOSTA} min por resposta`} muda={variacao(r.horasEconomizadas, horasAntes)} />
        <Indicador nome="Tempo de resposta da IA" valor={duracao(r.tempoIa.mediana)} detalhe={r.ateUmMinuto !== null ? `${r.ateUmMinuto}% em até 1 minuto` : undefined} muda={r.variacaoTempoIa === null ? null : -r.variacaoTempoIa} menorMelhor />
        <Indicador nome="Respostas fora do horário" valor={num(r.foraDoHorario)} detalhe={r.temHorario ? "fora do horário cadastrado" : "à noite e no fim de semana"} />
      </dl>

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
                {linha("IA", ia, r.tempoIa.n, "var(--serie-2)")}
                {linha("Sua equipe", eq, r.tempoEquipe.n, "var(--serie-3)")}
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

      {funil && (
        <Bloco titulo="Do contato à venda" sub="Como está o seu CRM agora.">
          <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <ul className="space-y-2.5">
              {funil.colunas.map((col) => (
                <li key={col.etapa} className="grid grid-cols-[8.5rem_1fr_auto] items-center gap-3 text-[13px]">
                  <span className="truncate text-tinta">{col.nome}</span>
                  <span className="h-2.5 overflow-hidden rounded-[4px] bg-trilho">
                    <span className="block h-full rounded-r-[4px]" style={{ width: `${pct(col.cartoes.length, Math.max(1, ...funil.colunas.map((x) => x.cartoes.length)))}%`, background: "var(--serie-1)" }} />
                  </span>
                  <span className="min-w-24 text-right text-tinta-media tabular-nums">
                    <b className="text-tinta">{col.cartoes.length}</b> {col.valorCentavos ? reais(col.valorCentavos) : ""}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="grid grid-cols-2 gap-3 self-start text-[13px]">
              {(
                [
                  ["Vendas", `${num(funil.ganhos)}`],
                  ["Vendido", reais(funil.ganhoCentavos)],
                  ["Em negociação", reais(funil.emAberto)],
                  ["Conversão", funil.conversao === null ? "—" : `${funil.conversao}%`],
                ] as const
              ).map(([n, v]) => (
                <div key={n} className="rounded-xl border border-linha px-3 py-2.5">
                  <dt className="text-tinta-suave">{n}</dt>
                  <dd className="mt-0.5 text-[17px] font-semibold text-tinta tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Bloco>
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
    </div>
  );
}
