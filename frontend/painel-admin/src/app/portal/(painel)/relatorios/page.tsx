import Link from "next/link";
import { ArrowDown, ArrowUp, Bot, CalendarCheck, Download, Hourglass, Lock, MessageCircle, MessagesSquare, MoonStar, Repeat, ShieldCheck, UserPlus, UserRound, Zap } from "lucide-react";
import { Contador } from "../vivo";
import { db } from "@/db";
import { dataParaDia } from "@/lib/agenda-datas";
import { exigirCliente } from "@/lib/cliente/sessao";
import { dashboardCliente, periodoCliente } from "@/lib/cliente/dados";
import { MINUTOS_POR_RESPOSTA, travadoSemWhatsapp } from "@/lib/cliente/recursos";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { RecursoBloqueado, WhatsappPrimeiro } from "../trava";
import { temAcesso } from "@/lib/cliente/planos";
import { relatorioCompleto } from "@/lib/cliente/relatorio";

const PERIODOS: [string, string][] = [
  ["hoje", "Hoje"],
  ["7dias", "7 dias"],
  ["30dias", "30 dias"],
  ["mes", "Este mês"],
];
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const curto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
/** 8 s · 2 min · 1 h 20 min */
function duracao(s: number | null) {
  if (s === null) return "—";
  if (s < 60) return `${Math.round(s)} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h${min % 60 ? ` ${min % 60} min` : ""}`;
}

/** Barras simples com o valor ao passar o mouse (uma cor só: é uma série só). */
function Barras({ itens, cor = "from-[#1d4ed8] to-[#60a5fa]", altura = "h-36", rotulos }: { itens: { rotulo: string; valor: number; dica: string }[]; cor?: string; altura?: string; rotulos: (i: number) => boolean }) {
  const max = Math.max(1, ...itens.map((x) => x.valor));
  return (
    <>
      <div className={`flex ${altura} items-end gap-[3px] border-b border-linha`} role="list">
        {itens.map((x, i) => (
          <div key={i} role="listitem" aria-label={x.dica} className="group relative flex h-full min-w-0 flex-1 items-end">
            <div className={`syn-barra w-full rounded-t-[4px] bg-gradient-to-t ${cor} opacity-85 transition group-hover:opacity-100`} style={{ height: x.valor ? `${Math.max(3, (x.valor / max) * 100)}%` : 0 }} />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-lg border border-linha bg-superficie px-2 py-1 text-xs font-semibold whitespace-nowrap text-tinta shadow-lg group-hover:block">{x.dica}</span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[3px] text-[10.5px] text-tinta-suave tabular-nums">
        {itens.map((x, i) => (
          <span key={i} className="min-w-0 flex-1 text-center">
            {rotulos(i) ? x.rotulo : ""}
          </span>
        ))}
      </div>
    </>
  );
}

/**
 * RELATÓRIOS do cliente (refeito em 28/11/2026): tudo o que a IA fez no período, contado das
 * mensagens gravadas (`lib/cliente/relatorio.ts`). Em destaque, a VELOCIDADE: em quanto tempo a IA
 * responde, quantas vezes mais rápido que a equipe e se melhorou. Comparações só com dados suficientes.
 */
export default async function RelatoriosCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const p = periodoCliente(texto(sp.periodo) || "30dias", dataParaDia(new Date()), texto(sp.de), texto(sp.ate));
  const banco = await db();
  const cfg = await configuracaoCliente(banco, c.clinicaId);
  if (travadoSemWhatsapp(cfg, c.admin)) return <WhatsappPrimeiro oQue="os seus relatórios" clinicaNome={c.clinicaNome} />;
  // START: relatório básico (os números e as mensagens por dia); o dashboard é do PRO em diante
  const completo = temAcesso(cfg?.plano, "relatorioCompleto");
  const comFollowup = temAcesso(cfg?.plano, "followup");
  const [r, painel] = await Promise.all([relatorioCompleto(banco, c.clinicaId, p), dashboardCliente(banco, c.clinicaId, p)]);
  const campo = "rounded-lg border border-linha bg-superficie px-3 py-1.5 text-xs text-tinta";
  const consulta = new URLSearchParams({ periodo: p.nome, de: p.de, ate: p.ate }).toString();
  const totalRespostas = r.daIa + r.daEquipe;

  const todosNumeros: { Icone: typeof Bot; cor: string; valor: number; casas?: number; sufixo?: string; nome: string; extra: string }[] = [
    { Icone: MessageCircle, cor: "text-[#2563eb] bg-[#2563eb]/10", valor: r.recebidas, nome: "Mensagens recebidas", extra: "de clientes no seu WhatsApp" },
    { Icone: Bot, cor: "text-[#2563eb] bg-[#2563eb]/10", valor: r.daIa, nome: "Mensagens da IA", extra: totalRespostas ? `${pct(r.daIa, totalRespostas)}% de todas as respostas` : "nenhuma resposta no período" },
    { Icone: MessagesSquare, cor: "text-[#7c3aed] bg-[#7c3aed]/10", valor: r.conversas, nome: "Conversas", extra: "com mensagem no período" },
    { Icone: ShieldCheck, cor: "text-[#16a34a] bg-[#16a34a]/10", valor: r.soIa, nome: "Atendidas só pela IA", extra: "sem ninguém da equipe precisar entrar" },
    { Icone: UserRound, cor: "text-[#ea580c] bg-[#ea580c]/10", valor: r.conversasComEquipe, nome: "Com a sua equipe", extra: "conversas em que alguém da empresa respondeu" },
    { Icone: UserPlus, cor: "text-[#7c3aed] bg-[#7c3aed]/10", valor: r.contatosNovos, nome: "Contatos novos", extra: "pessoas que falaram pela 1ª vez" },
    { Icone: MoonStar, cor: "text-[#0891b2] bg-[#0891b2]/10", valor: r.foraDoHorario, nome: "Respostas fora do horário", extra: r.temHorario ? "fora do horário de atendimento cadastrado" : "à noite (18h às 8h) e no fim de semana" },
    { Icone: Repeat, cor: "text-[#7c3aed] bg-[#7c3aed]/10", valor: r.followups.enviados, nome: "Follow-ups enviados", extra: r.followups.enviados ? `${r.followups.responderam} ${r.followups.responderam === 1 ? "cliente voltou" : "clientes voltaram"} a responder` : "a IA retoma quem parou de responder" },
    { Icone: CalendarCheck, cor: "text-[#16a34a] bg-[#16a34a]/10", valor: r.agendamentos, nome: "Horários marcados", extra: "pela IA na agenda" },
    { Icone: Hourglass, cor: "text-[#f59e0b] bg-[#f59e0b]/12", valor: r.horasEconomizadas, casas: r.horasEconomizadas % 1 ? 1 : 0, sufixo: " h", nome: "Tempo economizado", extra: `estimativa: ${MINUTOS_POR_RESPOSTA} min por mensagem da IA` },
  ];
  // sem follow-up no plano, o número de follow-ups (sempre zero) não aparece
  const numeros = comFollowup ? todosNumeros : todosNumeros.filter((x) => x.nome !== "Follow-ups enviados");
  const ia = r.tempoIa.mediana;
  const equipe = r.tempoEquipe.mediana;
  // as duas barras na mesma escala (a mais lenta ocupa a barra inteira)
  const maior = Math.max(ia ?? 0, equipe ?? 0);
  const largura = (v: number | null) => (v === null || !maior ? 0 : Math.max(2, (v / maior) * 100));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta sm:text-2xl">Relatórios</h1>
          <p className="text-sm text-tinta-suave">Tudo o que a IA fez · {p.rotulo}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PERIODOS.map(([v, nome]) => (
            <Link
              key={v}
              href={`/relatorios?periodo=${v}`}
              aria-current={p.nome === v ? "page" : undefined}
              className={`rounded-full border px-4 py-1.5 text-xs font-medium transition ${p.nome === v ? "border-[#3b82f6] bg-[#2563eb] text-white shadow-[0_6px_18px_-8px_rgb(37_99_235/0.9)]" : "border-linha bg-superficie text-tinta-media hover:text-tinta"}`}
            >
              {nome}
            </Link>
          ))}
          <form method="get" className="flex w-full items-center gap-1.5 sm:w-auto">
            <input type="hidden" name="periodo" value="personalizado" />
            <input type="date" name="de" defaultValue={p.de} aria-label="De" className={`${campo} min-w-0 flex-1 sm:flex-none`} />
            <span className="text-sm text-tinta-suave">até</span>
            <input type="date" name="ate" defaultValue={p.ate} aria-label="Até" className={`${campo} min-w-0 flex-1 sm:flex-none`} />
            <button type="submit" className={`${campo} font-semibold hover:border-[#3b82f6]`}>
              Ver
            </button>
          </form>
          {completo ? (
            <a href={`/relatorios/planilha?${consulta}`} className="inline-flex items-center gap-1.5 rounded-full border border-[#3b82f6]/70 bg-superficie/60 px-4 py-1.5 text-xs font-semibold text-tinta transition hover:border-[#60a5fa] hover:bg-superficie-2">
              <Download className="size-3.5" /> Baixar planilha
            </a>
          ) : (
            <a href="#relatorio-completo" title="Disponível a partir do plano SYN PRO" className="inline-flex items-center gap-1.5 rounded-full border border-linha bg-superficie/60 px-4 py-1.5 text-xs font-semibold text-tinta-suave transition hover:text-tinta">
              <Lock className="size-3.5" /> Baixar planilha
            </a>
          )}
        </div>
      </div>

      {/* velocidade: o destaque (relatório completo, PRO em diante) */}
      {completo && (
      <section className="cartao relative overflow-hidden p-5 sm:p-6">
        <span aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-[#2563eb]/12 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_1.2fr] lg:items-center">
          <div>
            <h2 className="flex items-center gap-2 font-titulo text-[15px] font-semibold text-tinta">
              <Zap className="size-5 text-[#f5b301]" fill="currentColor" /> Velocidade de resposta
            </h2>
            {ia === null ? (
              <p className="mt-3 text-[15px] text-tinta-media">A IA ainda não respondeu ninguém neste período.</p>
            ) : (
              <>
                <p className="mt-3 text-[15px] text-tinta-media">Metade das respostas da IA saiu em até</p>
                <p className="font-titulo text-[44px] leading-none font-bold tracking-tight text-tinta">{duracao(ia)}</p>
                <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  {r.vezesMaisRapida !== null && r.vezesMaisRapida > 1 && (
                    <span className="rounded-full bg-[#16a34a]/12 px-3 py-1 font-semibold text-verde-suave">
                      {r.vezesMaisRapida >= 10 ? Math.round(r.vezesMaisRapida) : r.vezesMaisRapida.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}× mais rápida que a equipe
                    </span>
                  )}
                  {r.variacaoTempoIa !== null && r.variacaoTempoIa !== 0 && (
                    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold ${r.variacaoTempoIa > 0 ? "bg-[#16a34a]/12 text-verde-suave" : "bg-[#f59e0b]/12 text-laranja-suave"}`}>
                      {r.variacaoTempoIa > 0 ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
                      {Math.abs(r.variacaoTempoIa)}% {r.variacaoTempoIa > 0 ? "mais rápida" : "mais lenta"} que no período anterior
                    </span>
                  )}
                </p>
                <p className="mt-2 text-[11.5px] text-tinta-suave">Inclui o tempo que a IA espera o cliente terminar de escrever (Configurações → Tempo para responder).</p>
              </>
            )}
          </div>
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 flex items-center justify-between text-[13px]">
                <span className="flex items-center gap-1.5 font-semibold text-tinta">
                  <Bot className="size-4 text-azul" /> IA
                </span>
                <span className="text-tinta-media tabular-nums">{ia === null ? "sem respostas da IA" : `${duracao(ia)} · ${r.tempoIa.n} ${r.tempoIa.n === 1 ? "resposta" : "respostas"}`}</span>
              </p>
              <div className="h-3 overflow-hidden rounded-full bg-trilho">
                <div className="syn-barra-h h-full rounded-full bg-gradient-to-r from-[#1d4ed8] to-[#60a5fa]" style={{ width: `${largura(ia)}%` }} />
              </div>
            </div>
            <div>
              <p className="mb-1.5 flex items-center justify-between text-[13px]">
                <span className="flex items-center gap-1.5 font-semibold text-tinta">
                  <UserRound className="size-4 text-laranja-suave" /> Sua equipe
                </span>
                <span className="text-tinta-media tabular-nums">{equipe === null ? "sem respostas da equipe" : `${duracao(equipe)} · ${r.tempoEquipe.n} ${r.tempoEquipe.n === 1 ? "resposta" : "respostas"}`}</span>
              </p>
              <div className="h-3 overflow-hidden rounded-full bg-trilho">
                <div className="h-full rounded-full bg-gradient-to-r from-[#ea580c] to-[#fb923c]" style={{ width: `${largura(equipe)}%` }} />
              </div>
            </div>
            {(r.tempoIa.n < 3 || r.tempoEquipe.n < 3) && <p className="text-[11.5px] text-tinta-suave">A comparação aparece quando a IA e a equipe tiverem pelo menos 3 respostas cada no período.</p>}
          </div>
        </div>
      </section>
      )}

      {/* os números */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {numeros.map(({ Icone, cor, valor, casas, sufixo, nome, extra }) => (
          <div key={nome} className="cartao cartao-vivo p-4">
            <span className={`grid size-9 place-items-center rounded-xl ${cor}`}>
              <Icone className="size-[18px]" />
            </span>
            <p className="mt-3 font-titulo text-[26px] leading-none font-bold text-tinta">
              <Contador valor={valor} casas={casas} sufixo={sufixo} />
            </p>
            <p className="mt-1.5 text-[13px] font-medium text-tinta">{nome}</p>
            <p className="mt-0.5 text-[11.5px] leading-snug text-tinta-suave">{extra}</p>
          </div>
        ))}
      </div>

      {/* quem respondeu */}
      {completo && totalRespostas > 0 && (
        <section className="cartao p-5">
          <h2 className="font-titulo text-[15px] font-semibold text-tinta">Quem respondeu os seus clientes</h2>
          <div className="mt-3 flex h-4 overflow-hidden rounded-full bg-trilho">
            <div className="h-full bg-[#2563eb]" style={{ width: `${pct(r.daIa, totalRespostas)}%` }} />
            <div className="h-full border-l-2 border-superficie bg-[#ea580c]" style={{ width: `${100 - pct(r.daIa, totalRespostas)}%` }} />
          </div>
          <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-tinta-media">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-[#2563eb]" /> IA: <b className="text-tinta">{r.daIa}</b> mensagens ({pct(r.daIa, totalRespostas)}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-[#ea580c]" /> Sua equipe: <b className="text-tinta">{r.daEquipe}</b> mensagens ({100 - pct(r.daIa, totalRespostas)}%)
            </span>
          </p>
        </section>
      )}

      <section className="cartao p-5 sm:p-6">
        <h2 className="font-titulo text-[15px] font-semibold text-tinta">Mensagens por dia</h2>
        <p className="mb-4 text-xs text-tinta-suave">Passe o dedo ou o mouse numa barra para ver o dia.</p>
        {r.recebidas === 0 ? (
          <p className="text-sm text-tinta-suave">Nenhuma mensagem no período.</p>
        ) : (
          <Barras
            itens={painel.dias.map((d) => ({ rotulo: curto(d.dia), valor: d.recebidas, dica: `${curto(d.dia)}: ${d.recebidas} recebidas · ${d.ia} da IA` }))}
            rotulos={(i) => painel.dias.length <= 10 || i % Math.ceil(painel.dias.length / 8) === 0 || i === painel.dias.length - 1}
          />
        )}
      </section>

      {completo && r.recebidas > 0 && (
        <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <section className="cartao p-5">
            <h2 className="font-titulo text-[15px] font-semibold text-tinta">Horários em que mais chegam mensagens</h2>
            <p className="mb-4 text-xs text-tinta-suave">Hora do dia (Brasília). Bom para saber quando a IA mais ajuda.</p>
            <Barras
              altura="h-28"
              cor="from-[#6d28d9] to-[#a78bfa]"
              itens={r.porHora.map((n, h) => ({ rotulo: `${h}h`, valor: n, dica: `${h}h às ${h + 1}h: ${n} ${n === 1 ? "mensagem" : "mensagens"}` }))}
              rotulos={(i) => i % 3 === 0}
            />
          </section>
          <section className="cartao p-5">
            <h2 className="font-titulo text-[15px] font-semibold text-tinta">Dias da semana</h2>
            <p className="mb-4 text-xs text-tinta-suave">Mensagens recebidas em cada dia.</p>
            <Barras
              altura="h-28"
              cor="from-[#0e7490] to-[#22d3ee]"
              itens={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ rotulo: SEMANA[d], valor: r.porSemana[d], dica: `${SEMANA[d]}: ${r.porSemana[d]}` }))}
              rotulos={() => true}
            />
          </section>
        </div>
      )}

      {!completo && (
        <div id="relatorio-completo" className="scroll-mt-6">
          <RecursoBloqueado recurso="relatorioCompleto" planoAtual={cfg?.plano} clinicaNome={c.clinicaNome} compacto />
        </div>
      )}
    </div>
  );
}
