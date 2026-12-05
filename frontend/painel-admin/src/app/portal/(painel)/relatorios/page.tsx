import Link from "next/link";
import type { ReactNode } from "react";
import { Download } from "lucide-react";
import { db } from "@/db";
import { dataParaDia } from "@/lib/agenda-datas";
import { exigirCliente } from "@/lib/cliente/sessao";
import { dashboardCliente, periodoCliente } from "@/lib/cliente/dados";
import { funilCliente } from "@/lib/cliente/crm";
import { MINUTOS_POR_RESPOSTA, travadoSemWhatsapp } from "@/lib/cliente/recursos";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { nivelDoPlano, temAcesso } from "@/lib/cliente/planos";
import { destaquesDoRelatorio, esperandoResposta, relatorioCompleto, variacao, type Relatorio } from "@/lib/cliente/relatorio";
import { reais, textoVendas } from "@/lib/formato";
import { PaineisDoPeriodo } from "../bi/paineis";
import { RecursoBloqueado, WhatsappPrimeiro } from "../trava";
import { NomeContato } from "../ui";

const PERIODOS: [string, string][] = [
  ["hoje", "Hoje"],
  ["7dias", "7 dias"],
  ["30dias", "30 dias"],
  ["mes", "Este mês"],
];
const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const curto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const pl = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

function Barras({ itens, altura = "h-32", rotulos }: { itens: { rotulo: string; valor: number; dica: string }[]; altura?: string; rotulos: (i: number) => boolean }) {
  const max = Math.max(1, ...itens.map((x) => x.valor));
  return (
    <>
      <div className={`flex ${altura} items-end gap-[3px] border-b border-linha`} role="list">
        {itens.map((x, i) => (
          <div key={i} role="listitem" aria-label={x.dica} tabIndex={0} className="group relative flex h-full min-w-0 flex-1 items-end outline-none">
            <div className="w-full rounded-t-[4px] bg-marca transition group-hover:opacity-75 group-focus:opacity-75" style={{ height: x.valor ? `${Math.max(3, (x.valor / max) * 100)}%` : 0 }} />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md bg-tinta px-2 py-1 text-xs whitespace-nowrap text-superficie group-hover:block group-focus:block">{x.dica}</span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[3px] text-[11px] text-tinta-suave tabular-nums">
        {itens.map((x, i) => (
          <span key={i} className="min-w-0 flex-1 text-center whitespace-nowrap">
            {rotulos(i) ? x.rotulo : ""}
          </span>
        ))}
      </div>
    </>
  );
}

/** Cor de cada número (03/12/2026: mais dados, menos texto, mais cor). */
const COR_NUMERO: Record<string, string> = {
  "Pessoas atendidas": "#3b82f6",
  "Cuidadas só pela IA": "#22c55e",
  "Respostas fora do horário": "#8b5cf6",
  "Tempo economizado": "#f59e0b",
  "Mensagens recebidas": "#06b6d4",
  "Contatos novos": "#ec4899",
  "Horários combinados": "#14b8a6",
  "Com a sua equipe": "#64748b",
};
function Numero({ nome, valor, detalhe, muda }: { nome: string; valor: string; detalhe?: string; muda?: number | null }) {
  const cor = COR_NUMERO[nome] ?? "#3b82f6";
  return (
    <div className="border-t-[3px] bg-superficie px-5 py-4" style={{ borderTopColor: cor }}>
      <dt className="flex items-center gap-1.5 text-[13px] text-tinta-media">
        <span className="size-2 rounded-full" style={{ background: cor }} aria-hidden />
        {nome}
      </dt>
      <dd className="mt-1 flex items-baseline gap-2">
        <span className="text-[26px] leading-none font-semibold tracking-tight tabular-nums" style={{ color: valor === "0" || valor === "0 h" ? undefined : cor }}>{valor}</span>
        {muda !== undefined && muda !== null && muda !== 0 && (
          <span className={`text-[13px] font-medium tabular-nums ${muda > 0 ? "text-verde-suave" : "text-laranja-suave"}`} title="Comparado ao período anterior do mesmo tamanho">
            {muda > 0 ? "+" : ""}
            {muda}%
          </span>
        )}
      </dd>
      {detalhe && <dd className="mt-1.5 text-[12px] leading-snug text-tinta-suave">{detalhe}</dd>}
    </div>
  );
}
const Grade = ({ children, colunas }: { children: ReactNode; colunas: string }) => <dl className={`grid gap-px overflow-hidden rounded-xl border border-linha bg-linha ${colunas}`}>{children}</dl>;
const Bloco = ({ titulo, sub, children, className = "" }: { titulo: string; sub?: string; children: ReactNode; className?: string }) => (
  <section className={`cartao p-5 ${className}`}>
    <h2 className="text-[15px] font-semibold text-tinta">{titulo}</h2>
    {sub && <p className="mt-0.5 text-[13px] text-tinta-suave">{sub}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

/** START: a resposta em uma frase + 4 números + mensagens por dia. Útil, sem detalhe. */
function Resumo({ r, rotulo }: { r: Relatorio; rotulo: string }) {
  if (!r.recebidas) return <p className="cartao p-5 text-[15px] text-tinta-media">Nenhuma mensagem chegou neste período.</p>;
  // 03/12/2026: menos texto: o resumo virou três números grandes
  const itens: [string, number, string][] = [
    [r.pessoas === 1 ? "pessoa falou com você" : "pessoas falaram com você", r.pessoas, "#3b82f6"],
    [r.daIa === 1 ? "resposta da IA" : "respostas da IA", r.daIa, "#22c55e"],
    [r.soIa === 1 ? "conversa só com a IA" : "conversas só com a IA", r.soIa, "#8b5cf6"],
  ];
  return (
    <section className="cartao flex flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4" aria-label={rotulo}>
      <span className="text-[13px] font-medium text-tinta-suave">{rotulo}</span>
      {itens.map(([texto, n, cor]) => (
        <span key={texto} className="flex items-baseline gap-2">
          <b className="text-[28px] leading-none font-semibold tabular-nums" style={{ color: cor }}>
            {n.toLocaleString("pt-BR")}
          </b>
          <span className="text-[14px] text-tinta-media">{texto}</span>
        </span>
      ))}
    </section>
  );
}

/**
 * RELATÓRIOS por plano (29/11/2026, pedido do Matheus), sempre contados das mensagens gravadas:
 *  - START: a resposta em uma frase, 4 números e as mensagens por dia.
 *  - PRO: + comparação com o período anterior, velocidade IA × equipe, quem respondeu, dias e horas, planilha.
 *  - ELITE: + recomendações, do contato à venda (R$ do CRM), quem espera resposta agora, mapa dia × hora,
 *    recorrência e follow-up.
 * 04/12/2026: os antigos "Painéis BI" entraram aqui (insights em cima, gráficos embaixo; `/bi` redireciona).
 */
export default async function RelatoriosCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const p = periodoCliente(texto(sp.periodo) || "30dias", dataParaDia(new Date()), texto(sp.de), texto(sp.ate));
  const banco = await db();
  const cfg = await configuracaoCliente(banco, c.clinicaId);
  if (travadoSemWhatsapp(cfg, c.admin)) return <WhatsappPrimeiro oQue="os seus relatórios" clinicaNome={c.clinicaNome} />;
  const nivel = nivelDoPlano(cfg?.plano);
  const pro = nivel !== "start";
  const elite = nivel === "elite";
  const [r, painel, funil, espera] = await Promise.all([
    relatorioCompleto(banco, c.clinicaId, p),
    dashboardCliente(banco, c.clinicaId, p),
    elite ? funilCliente(banco, c.clinicaId) : null,
    elite ? esperandoResposta(banco, c.clinicaId) : [],
  ]);
  const campo = "rounded-lg border border-linha-forte bg-superficie px-3 py-1.5 text-[13px] text-tinta";
  const a = r.anterior;
  const destaques = elite ? destaquesDoRelatorio(r) : [];
  // Relatórios + Painéis BI numa página só (04/12/2026): insights em cima, gráficos embaixo
  const comGraficos = temAcesso(cfg?.plano, "bi");
  const online = cfg?.whatsapp === "conectado";
  const vendas = funil ? textoVendas(funil.ganhos, funil.ganhoCentavos, funil.ganhosSemValor) : null;
  const chamou = r.chamouEquipe;
  const fora = r.temHorario ? "fora do horário cadastrado" : "à noite (18h às 8h) e no fim de semana";

  return (
    <div className="mx-auto w-full max-w-[1180px] space-y-4 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta">Relatórios</h1>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Período" className="flex gap-1 rounded-lg border border-linha bg-superficie p-1">
            {PERIODOS.map(([v, nome]) => (
              <Link key={v} href={`/relatorios?periodo=${v}`} aria-current={p.nome === v ? "page" : undefined} className={`rounded-md px-3 py-1.5 text-[13px] ${p.nome === v ? "bg-marca font-medium text-white" : "text-tinta-media hover:bg-realce"}`}>
                {nome}
              </Link>
            ))}
          </nav>
          {pro && (
            <>
              <form method="get" className="flex items-center gap-1.5">
                <input type="hidden" name="periodo" value="personalizado" />
                <input type="date" name="de" defaultValue={p.de} aria-label="De" className={`${campo} min-w-0`} />
                <input type="date" name="ate" defaultValue={p.ate} aria-label="Até" className={`${campo} min-w-0`} />
                <button type="submit" className={`${campo} font-medium hover:bg-realce`}>
                  Ver
                </button>
              </form>
              <a href={`/relatorios/planilha?${new URLSearchParams({ periodo: p.nome, de: p.de, ate: p.ate })}`} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-azul hover:underline">
                <Download className="size-4" /> Planilha
              </a>
            </>
          )}
        </div>
      </div>

      <Resumo r={r} rotulo={p.rotulo} />

      {elite && (destaques.length > 0 || chamou.conversas > 0 || r.followups.enviados > 0) && (
        <Bloco titulo="O que os números mostram">
          <ul className="grid gap-x-8 gap-y-3 text-[14px] leading-relaxed text-tinta lg:grid-cols-2">
            {destaques.map((d) => (
              <li key={d} className="border-l-2 border-azul pl-3">
                {d}
              </li>
            ))}
            {r.followups.enviados > 0 && (
              <li className="border-l-2 border-azul pl-3">
                Follow-ups: {r.followups.enviados} enviados, {pl(r.followups.responderam, "cliente voltou", "clientes voltaram")} a responder.
              </li>
            )}
          </ul>
          {chamou.conversas > 0 && (
            <div className="mt-4 rounded-xl border border-linha bg-superficie-2 p-4">
              <p className="text-[14px] font-medium text-tinta">
                Em {pl(chamou.conversas, "conversa", "conversas")} a IA chamou a equipe. Veja as perguntas que ela não soube responder:
              </p>
              {chamou.perguntas.length > 0 && (
                <ul className="mt-2.5 space-y-2 text-[13.5px]">
                  {chamou.perguntas.map((q) => (
                    <li key={`${q.contatoId}-${q.em.getTime()}`} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span className="min-w-0 flex-1 text-tinta">“{q.texto.length > 220 ? `${q.texto.slice(0, 220)}…` : q.texto}”</span>
                      <Link href={`/conversas?c=${q.contatoId}`} className="shrink-0 text-[12.5px] text-azul hover:underline">
                        <NomeContato nome={q.nome} telefone={q.telefone} semRotulo />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2.5 text-[12.5px] text-tinta-suave">Conte para a SYN as respostas certas: a base da IA melhora e ela passa a responder sozinha.</p>
            </div>
          )}
        </Bloco>
      )}

      <Grade colunas={pro ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2 lg:grid-cols-4"}>
        <Numero nome="Pessoas atendidas" valor={r.pessoas.toLocaleString("pt-BR")} detalhe={elite && r.pessoas ? `${r.pessoas - r.recorrentes} novas e ${r.recorrentes} que voltaram` : undefined} />
        <Numero nome="Cuidadas só pela IA" valor={r.soIa.toLocaleString("pt-BR")} detalhe={r.conversas ? `${pct(r.soIa, r.conversas)}% das conversas` : undefined} muda={pro ? variacao(r.soIa, a.soIa) : undefined} />
        <Numero nome="Respostas fora do horário" valor={r.foraDoHorario.toLocaleString("pt-BR")} detalhe={fora} />
        {/* "tempo economizado" só a partir de 1 h (04/12/2026) */}
        {r.horasEconomizadas >= 1 && <Numero nome="Tempo economizado" valor={`${r.horasEconomizadas.toLocaleString("pt-BR")} h`} detalhe={`estimativa de ${MINUTOS_POR_RESPOSTA} min por resposta`} />}
        {pro && (
          <>
            <Numero nome="Mensagens recebidas" valor={r.recebidas.toLocaleString("pt-BR")} muda={variacao(r.recebidas, a.recebidas)} />
            <Numero nome="Contatos novos" valor={r.contatosNovos.toLocaleString("pt-BR")} muda={variacao(r.contatosNovos, a.contatosNovos)} />
            <Numero nome="Horários combinados" valor={r.agendamentos.toLocaleString("pt-BR")} detalhe="registrados pela IA na conversa" muda={variacao(r.agendamentos, a.agendamentos)} />
            <Numero nome="Com a sua equipe" valor={r.conversasComEquipe.toLocaleString("pt-BR")} detalhe={r.conversas ? `${pct(r.conversasComEquipe, r.conversas)}% das conversas` : undefined} />
          </>
        )}
      </Grade>

      {elite && funil && (
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Bloco titulo="Do contato à venda" sub="Como está o seu CRM agora.">
            <ul className="space-y-2.5">
              {funil.colunas.map((col) => (
                <li key={col.etapa} className="grid grid-cols-[8.5rem_1fr_auto] items-center gap-3 text-[13px]">
                  <span className="truncate text-tinta">{col.nome}</span>
                  <span className="h-2.5 overflow-hidden rounded-sm bg-trilho">
                    <span className={`block h-full rounded-r-[4px] ${col.tipo === "perdido" ? "bg-[#ef4444]" : /cliente|vend|fech/i.test(`${col.etapa} ${col.nome}`) ? "bg-[#22c55e]" : "bg-marca"}`} style={{ width: `${pct(col.cartoes.length, Math.max(1, ...funil.colunas.map((x) => x.cartoes.length)))}%` }} />
                  </span>
                  <span className="min-w-28 text-right text-tinta-media tabular-nums">
                    <b className="text-tinta">{col.cartoes.length}</b> {col.valorCentavos ? reais(col.valorCentavos) : ""}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[13px] text-tinta-media">
              {funil.ganhos > 0 ? (funil.ganhoCentavos ? `${pl(funil.ganhos, "venda", "vendas")}, ${reais(funil.ganhoCentavos)}.` : `${pl(funil.ganhos, "venda", "vendas")}.`) : "Nenhuma venda marcada ainda."} {funil.emAberto ? `${reais(funil.emAberto)} em negociação.` : ""}
              {funil.conversao !== null && ` De cada 100 negócios decididos, ${funil.conversao} viraram venda.`}
              {funil.motivosPerda[0] && ` Principal motivo de perda: ${funil.motivosPerda[0][0].toLowerCase()}.`}
            </p>
            {vendas?.aviso && <p className="mt-2 text-[12.5px] font-medium text-laranja-suave">{vendas.aviso}</p>}
          </Bloco>
          <Bloco titulo="Esperando resposta agora" sub="Há mais de 30 minutos.">
            {!online ? (
              <p className="text-sm text-tinta-media">Pausado: WhatsApp desconectado.</p>
            ) : espera.length === 0 ? (
              <p className="text-sm text-tinta-media">Ninguém esperando. Tudo em dia.</p>
            ) : (
              <ul className="space-y-2.5 text-[13px]">
                {espera.slice(0, 6).map((x) => (
                  <li key={x.contatoId} className="flex justify-between gap-3">
                    <Link href={`/conversas?c=${x.contatoId}`} className="truncate font-medium text-azul hover:underline">
                      <NomeContato nome={x.nome} telefone={x.telefone} semRotulo />
                    </Link>
                    <span className="shrink-0 text-tinta-suave tabular-nums">{x.em.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                  </li>
                ))}
                {espera.length > 6 && (
                  <li>
                    <Link href="/conversas?filtro=nao_lidas" className="font-medium text-azul hover:underline">
                      Ver todas as {espera.length}
                    </Link>
                  </li>
                )}
              </ul>
            )}
          </Bloco>
        </div>
      )}

      {comGraficos ? (
        <div id="graficos" className="space-y-4 scroll-mt-4">
          <PaineisDoPeriodo r={r} painel={painel} />
        </div>
      ) : (
        <Bloco titulo="Mensagens por dia">
          {r.recebidas === 0 ? (
            <p className="text-sm text-tinta-suave">Nenhuma mensagem no período.</p>
          ) : (
            <Barras
              itens={painel.dias.map((d) => ({ rotulo: curto(d.dia), valor: d.recebidas, dica: `${curto(d.dia)}: ${d.recebidas} recebidas, ${d.ia} da IA` }))}
              rotulos={(i) => painel.dias.length <= 10 || i % Math.ceil(painel.dias.length / 8) === 0}
            />
          )}
        </Bloco>
      )}

      {!elite && <RecursoBloqueado recurso={pro ? "relatorioElite" : "relatorioCompleto"} planoAtual={cfg?.plano} clinicaNome={c.clinicaNome} compacto />}
    </div>
  );
}
