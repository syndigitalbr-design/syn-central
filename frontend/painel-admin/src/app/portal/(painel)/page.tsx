import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  Bot,
  ChartNoAxesColumn,
  CheckCircle2,
  Clock3,
  Hourglass,
  MessageCircle,
  MessageSquareText,
  Percent,
  Timer,
  UserPlus,
} from "lucide-react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clinicas } from "@/db/schema";
import { primeiroNomeCliente } from "@/lib/cliente/auth";
import {
  atendimentosPorDia,
  configuracaoCliente,
  fotosDosContatos,
  resumoConversas,
  textosDasConversas,
  NOMES_STATUS,
  numerosInicio,
  type StatusConversa,
} from "@/lib/cliente/painel";
import { esperandoResposta } from "@/lib/cliente/relatorio";
import {
  MINUTOS_POR_RESPOSTA,
  retornoDoMes,
  travadoSemWhatsapp,
} from "@/lib/cliente/recursos";
import { exigirCliente } from "@/lib/cliente/sessao";
import { FalarComSyn } from "./suporte";
import { WhatsappPrimeiro } from "./trava";
import { GraficoAtendimentos } from "./grafico-atendimentos";
import { FotoContato, NomeContato, Sparkline } from "./ui";
import { Contador } from "./vivo";

const FUSO = { timeZone: "America/Sao_Paulo" } as const;
const DIA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
const rotuloDia = (d: string, curto: boolean) =>
  curto
    ? DIA_SEMANA[new Date(`${d}T12:00:00Z`).getUTCDay()]
    : `${d.slice(8)}/${d.slice(5, 7)}`;
const hojeExtenso = () =>
  new Date().toLocaleDateString("pt-BR", {
    ...FUSO,
    weekday: "long",
    day: "numeric",
    month: "long",
  });
function saudacao() {
  const h = Number(
    new Date()
      .toLocaleTimeString("pt-BR", { ...FUSO, hour: "2-digit", hour12: false })
      .slice(0, 2),
  );
  return h >= 5 && h < 12
    ? "Bom dia"
    : h >= 12 && h < 18
      ? "Boa tarde"
      : "Boa noite";
}
const tempo = (s: number | null) =>
  s === null
    ? "—"
    : s < 60
      ? `${Math.round(s)} s`
      : `${Math.round(s / 60)} min`;
const ha = (d: Date) => {
  const min = Math.round((Date.now() - d.getTime()) / 60_000);
  return min < 1
    ? "agora"
    : min < 60
      ? `há ${min} min`
      : min < 1440
        ? `há ${Math.round(min / 60)} h`
        : `há ${Math.round(min / 1440)} d`;
};
const COR_STATUS: Record<StatusConversa, string> = {
  nova: "bg-azul/15 text-azul",
  ia: "bg-[#8b5cf6]/15 text-[#8b5cf6]",
  em_atendimento: "bg-[#f59e0b]/15 text-[#c27803]",
  resolvida: "bg-[#22c55e]/15 text-[#16a34a]",
};

/** Um número do dia, com a cor dele, a variação e a linhazinha dos últimos 7 dias. */
function NumeroDoDia({
  titulo,
  valor,
  sufixo = "",
  nota,
  variacao,
  serie,
  cor,
  Icone,
}: {
  titulo: string;
  valor: ReactNode;
  sufixo?: string;
  nota: string;
  variacao?: number | null;
  serie?: number[];
  cor: string;
  Icone: typeof Clock3;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-linha bg-superficie p-4">
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-1"
        style={{ background: cor }}
      />
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-tinta-media">{titulo}</p>
        <span
          className="grid size-8 place-items-center rounded-lg"
          style={{ background: `${cor}1f`, color: cor }}
        >
          <Icone aria-hidden className="size-4" strokeWidth={2.2} />
        </span>
      </div>
      <p className="mt-2 font-titulo text-[30px] leading-none font-semibold tracking-tight text-tinta tabular-nums">
        {valor}
        {sufixo && (
          <span className="ml-0.5 text-[18px] text-tinta-media">{sufixo}</span>
        )}
      </p>
      <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-tinta-suave">
        {variacao !== undefined && variacao !== null && (
          <span
            className={`rounded-full px-1.5 py-0.5 font-semibold ${variacao >= 0 ? "bg-[#22c55e]/15 text-[#16a34a]" : "bg-[#ef4444]/15 text-[#dc2626]"}`}
          >
            {variacao >= 0 ? "▲" : "▼"} {Math.abs(variacao)}%
          </span>
        )}
        {nota}
      </p>
      {serie && serie.some((v) => v > 0) && (
        <Sparkline valores={serie} className="mt-2 h-8 w-full" />
      )}
    </div>
  );
}

/**
 * INÍCIO DO PAINEL DO CLIENTE (refeito em 03/12/2026, pedido do Matheus: "bugado, dados feios; faça algo
 * bonito, inspirado no painel admin"). De cima para baixo:
 * 1. a faixa de boas-vindas (saudação, situação do WhatsApp e da IA, o próximo passo);
 * 2. os números de hoje (mensagens, contatos novos, tempo de resposta da IA, respondidas pela IA);
 * 3. à esquerda, o que a IA fez no mês e o gráfico; à direita, quem está esperando a equipe e as
 *    últimas conversas (cada uma abre a conversa).
 */
export default async function InicioCliente({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const dias = sp.dias === "30" ? 30 : 7;
  const banco = await db();
  const [n, serie, cfg, retorno, esperando, conversas, [dono]] =
    await Promise.all([
      numerosInicio(banco, c.clinicaId),
      atendimentosPorDia(banco, c.clinicaId, dias),
      configuracaoCliente(banco, c.clinicaId),
      retornoDoMes(banco, c.clinicaId),
      esperandoResposta(banco, c.clinicaId),
      resumoConversas(banco, c.clinicaId),
      banco
        .select({ responsavel: clinicas.responsavel })
        .from(clinicas)
        .where(eq(clinicas.id, c.clinicaId)),
    ]);
  const online = cfg?.whatsapp === "conectado";
  const travado = travadoSemWhatsapp(cfg, c.admin);
  const iaLigada = cfg?.modo === "ia";
  // a saudação é sempre para o CLIENTE (o responsável cadastrado), mesmo com um admin logado
  const nome = primeiroNomeCliente(dono?.responsavel ?? "") || c.clinicaNome;
  const foto = cfg?.foto || c.fotoUrl;
  const mes = MESES[Number(retorno.mes.slice(5)) - 1];
  const ultimas = conversas.slice(0, 6);
  const [fotos, textos] = await Promise.all([fotosDosContatos(banco, c.clinicaId, ultimas.map((x) => x.id)), textosDasConversas(banco, ultimas)]);

  const frase = !online
    ? "Falta só um passo para a IA começar a atender: conectar o WhatsApp da empresa."
    : !iaLigada
      ? "Seu WhatsApp está conectado e as mensagens já aparecem aqui. A IA ainda está desligada."
      : retorno.respostasIa > 0
        ? `Este mês a IA já respondeu ${retorno.respostasIa.toLocaleString("pt-BR")} ${retorno.respostasIa === 1 ? "mensagem" : "mensagens"} por você.`
        : "Tudo pronto! A IA responde assim que alguém escrever no seu WhatsApp.";

  return (
    <div className="space-y-4">
      {/* 1. boas-vindas */}
      <section className="syn-surgir relative overflow-hidden rounded-2xl bg-[linear-gradient(120deg,#13285c_0%,#1d4ed8_60%,#3b82f6_100%)] px-5 py-6 text-white sm:px-8">
        <svg
          aria-hidden
          viewBox="0 0 120 120"
          className="pointer-events-none absolute -top-10 -right-6 size-56 opacity-[0.12]"
        >
          <path d="M28 0H62L120 92V120H96Z" fill="#fff" />
        </svg>
        <div className="relative flex flex-wrap items-center gap-x-6 gap-y-4">
          <Link
            href="/whatsapp"
            title={online ? "WhatsApp conectado" : "Conectar o WhatsApp"}
            className="relative shrink-0"
          >
            {foto ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto do WhatsApp da empresa
              <img
                src={foto}
                alt=""
                className="size-[76px] rounded-full object-cover ring-4 ring-white/30"
              />
            ) : (
              <span className="grid size-[76px] place-items-center rounded-full bg-white/15 text-[30px] font-bold ring-4 ring-white/30">
                {(nome[0] ?? "?").toUpperCase()}
              </span>
            )}
            <span
              className={`absolute right-0.5 bottom-0.5 size-4 rounded-full border-[3px] border-[#1d4ed8] ${online ? "bg-[#25d366]" : "bg-[#f87171]"}`}
            />
          </Link>
          <div className="min-w-0 flex-1 basis-64">
            <p className="text-[13px] text-white/75 first-letter:uppercase">
              {hojeExtenso()} · {c.clinicaNome}
            </p>
            <h1 className="mt-0.5 font-titulo text-[26px] leading-tight font-semibold tracking-tight sm:text-[32px]">
              {saudacao()}, {nome}!
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-white/85">
              {frase}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-[12.5px] font-semibold">
              {/* 09/12/2026: positivo/ligado verde, negativo/desligado vermelho */}
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-white ${online ? "bg-[#2f7d57]" : "bg-[#b4403a]"}`}>
                <span
                  className={`size-2 rounded-full ${online ? "syn-pulso bg-[#25d366]" : "bg-[#fecaca]"}`}
                />
                {online ? "WhatsApp conectado" : "WhatsApp desconectado"}
              </span>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-white ${iaLigada ? "bg-[#2f7d57]" : "bg-[#b4403a]"}`}>
                <Bot aria-hidden className="size-3.5" />{" "}
                {iaLigada ? "IA atendendo" : "IA desligada"}
              </span>
              {online && esperando.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f59e0b] px-3 py-1 text-[#3b2400]">
                  <Hourglass aria-hidden className="size-3.5" />{" "}
                  {esperando.length}{" "}
                  {esperando.length === 1
                    ? "pessoa esperando"
                    : "pessoas esperando"}{" "}
                  a equipe
                </span>
              )}
            </div>
          </div>
          {!travado && !online ? (
            <Link
              href="/whatsapp"
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[14px] font-semibold text-[#1d4ed8] hover:bg-white/90"
            >
              Conectar WhatsApp <ArrowRight className="size-4" />
            </Link>
          ) : !travado && !iaLigada ? (
            <FalarComSyn
              mensagem={`Olá! Sou da ${c.clinicaNome} e quero ligar a IA no nosso WhatsApp.`}
            >
              Pedir para ligar a IA
            </FalarComSyn>
          ) : null}
        </div>
      </section>

      {travado ? (
        <WhatsappPrimeiro oQue="os seus números" clinicaNome={c.clinicaNome} />
      ) : (
        <>
          {/* 2. os números de hoje (WhatsApp desconectado: esmaecidos, "enquanto conectado", 04/12/2026) */}
          {!online && (
            <p className="-mb-1 text-[12.5px] font-medium text-tinta-suave">
              WhatsApp desconectado: os números abaixo são de enquanto estava conectado.
            </p>
          )}
          <section
            className={`grid grid-cols-2 gap-3 lg:grid-cols-4 ${online ? "" : "opacity-55 saturate-50"}`}
            title={online ? undefined : "Enquanto conectado"}
          >
            <NumeroDoDia
              titulo="Mensagens hoje"
              valor={<Contador valor={n.mensagensHoje.valor} />}
              nota={`ontem: ${n.mensagensHoje.ontem.toLocaleString("pt-BR")}`}
              variacao={n.mensagensHoje.variacao}
              serie={n.mensagensHoje.serie}
              cor="#3b82f6"
              Icone={MessageCircle}
            />
            <NumeroDoDia
              titulo="Contatos novos"
              valor={<Contador valor={n.contatosNovos.valor} />}
              nota="nos últimos 7 dias"
              variacao={n.contatosNovos.variacao}
              serie={n.contatosNovos.serie}
              cor="#22c55e"
              Icone={UserPlus}
            />
            <NumeroDoDia
              titulo="Tempo de resposta"
              valor={tempo(n.tempoResposta.segundos)}
              nota="média da IA, 7 dias"
              cor="#8b5cf6"
              Icone={Timer}
            />
            <NumeroDoDia
              titulo="Respondidas pela IA"
              valor={
                n.taxaResposta.valor === null ? (
                  "—"
                ) : (
                  <Contador valor={n.taxaResposta.valor} />
                )
              }
              sufixo={n.taxaResposta.valor === null ? "" : "%"}
              nota="das mensagens, 7 dias"
              cor="#f59e0b"
              Icone={Percent}
            />
          </section>

          {/* 3. o mês + gráfico | esperando + últimas conversas */}
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4">
              <section className="cartao p-5 sm:px-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-titulo text-[16px] font-semibold text-tinta">
                    O que a IA fez em {mes}
                  </h2>
                  <Link
                    href="/relatorios"
                    className="text-[13px] font-medium text-azul hover:underline"
                  >
                    Ver o relatório →
                  </Link>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(0,1fr))]">
                  {[
                    {
                      v: retorno.horasEconomizadas,
                      casas: retorno.horasEconomizadas % 1 ? 1 : 0,
                      suf: " h",
                      r: "economizadas",
                      a: `Estimativa: ${MINUTOS_POR_RESPOSTA} min por resposta da IA`,
                      I: Clock3,
                      cor: "#3b82f6",
                    },
                    {
                      v: retorno.semHumano,
                      casas: 0,
                      suf: "",
                      r: "conversas resolvidas só pela IA",
                      a: "Sem ninguém da equipe",
                      I: CheckCircle2,
                      cor: "#22c55e",
                    },
                    {
                      v: retorno.respostasIa,
                      casas: 0,
                      suf: "",
                      r: "mensagens que a equipe não precisou escrever",
                      a: "Respostas da IA no mês",
                      I: MessageSquareText,
                      cor: "#8b5cf6",
                    },
                  ]
                    // "horas economizadas" só a partir de 1 h (04/12/2026)
                    .filter((x) => x.r !== "economizadas" || x.v >= 1)
                    .map(({ v, casas, suf, r, a, I, cor }) => (
                    <div
                      key={r}
                      title={a}
                      className="rounded-xl p-4"
                      style={{ background: `${cor}14` }}
                    >
                      <I
                        aria-hidden
                        className="size-5"
                        style={{ color: cor }}
                        strokeWidth={2.2}
                      />
                      <p className="mt-2 font-titulo text-[30px] leading-none font-semibold tracking-tight text-tinta tabular-nums">
                        <Contador valor={v} casas={casas} sufixo={suf} />
                      </p>
                      <p className="mt-1.5 text-[13px] leading-snug text-tinta-media">
                        {r}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="cartao p-5 sm:px-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-titulo text-[16px] font-semibold text-tinta">
                    <ChartNoAxesColumn
                      className="size-5 text-azul"
                      strokeWidth={2.4}
                    />{" "}
                    Atendimentos por dia
                  </h2>
                  <div
                    role="tablist"
                    className="flex rounded-full border border-linha bg-superficie-2 p-0.5 text-xs"
                  >
                    {[7, 30].map((d) => (
                      <Link
                        key={d}
                        href={d === 7 ? "/" : "/?dias=30"}
                        aria-current={dias === d ? "true" : undefined}
                        className={`rounded-full px-3 py-1 font-medium transition ${dias === d ? "bg-marca text-white" : "text-tinta-media hover:text-tinta"}`}
                      >
                        {d} dias
                      </Link>
                    ))}
                  </div>
                </div>
                <GraficoAtendimentos
                  key={dias}
                  pontos={serie.map((d, i) => ({
                    rotulo: rotuloDia(d.dia, dias === 7),
                    valor: d.n,
                    hoje: i === serie.length - 1,
                  }))}
                />
              </section>
            </div>

            <div className="min-w-0 space-y-4">
              <section className="cartao p-5">
                <h2 className="flex items-center gap-2 font-titulo text-[16px] font-semibold text-tinta">
                  <Hourglass aria-hidden className="size-4 text-[#f59e0b]" />{" "}
                  Esperando a equipe
                </h2>
                {!online ? (
                  <p className="mt-3 flex items-center gap-2 rounded-xl bg-superficie-2 px-3 py-2.5 text-[13.5px] text-tinta-media">
                    <Hourglass aria-hidden className="size-4 text-tinta-suave" />{" "}
                    Pausado: WhatsApp desconectado.
                  </p>
                ) : esperando.length === 0 ? (
                  <p className="mt-3 flex items-center gap-2 rounded-xl bg-[#22c55e]/10 px-3 py-2.5 text-[13.5px] text-tinta-media">
                    <CheckCircle2
                      aria-hidden
                      className="size-4 text-[#22c55e]"
                    />{" "}
                    Ninguém esperando. Tudo respondido!
                  </p>
                ) : (
                  <ul className="mt-3 space-y-1.5">
                    {esperando.slice(0, 5).map((e) => (
                      <li key={e.contatoId}>
                        <Link
                          href={`/conversas?c=${e.contatoId}`}
                          className="flex items-center justify-between gap-3 rounded-xl bg-[#f59e0b]/10 px-3 py-2 text-[13.5px] hover:bg-[#f59e0b]/20"
                        >
                          <span className="min-w-0 truncate font-medium text-tinta">
                            <NomeContato nome={e.nome} telefone={e.telefone} />
                          </span>
                          <span className="shrink-0 text-[12px] text-tinta-suave">
                            {ha(e.em)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="cartao p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-titulo text-[16px] font-semibold text-tinta">
                    Últimas conversas
                  </h2>
                  <Link
                    href="/conversas"
                    className="text-[13px] font-medium text-azul hover:underline"
                  >
                    Ver todas →
                  </Link>
                </div>
                {ultimas.length === 0 ? (
                  <p className="mt-3 text-[13.5px] text-tinta-suave">
                    Nenhuma conversa ainda. Assim que alguém escrever no
                    WhatsApp, ela aparece aqui.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-linha">
                    {ultimas.map((x) => (
                      <li key={x.id}>
                        <Link
                          href={`/conversas?c=${x.id}`}
                          className="flex items-center gap-3 py-2.5 hover:opacity-80"
                        >
                          <FotoContato foto={fotos.get(x.id) ?? null} className="size-9" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span className="truncate text-[14px] font-medium text-tinta">
                                <NomeContato nome={x.nome} telefone={x.telefone} />
                              </span>
                              <span className="shrink-0 text-[11.5px] text-tinta-suave">
                                {ha(x.ultimaEm)}
                              </span>
                            </span>
                            <span className="flex items-center gap-2">
                              <span className="min-w-0 flex-1 truncate text-[12.5px] text-tinta-suave">
                                {x.ultimaOrigem === "ia"
                                  ? "IA: "
                                  : x.ultimaOrigem === "humano"
                                    ? "Equipe: "
                                    : ""}
                                {textos.get(x.ultimaId)}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${COR_STATUS[x.status]}`}
                              >
                                {NOMES_STATUS[x.status]}
                              </span>
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
