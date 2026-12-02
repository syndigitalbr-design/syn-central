import Link from "next/link";
import {
  ArrowRight,
  Bot,
  ChartNoAxesColumn,
  CheckCircle2,
  Clock3,
  MessageSquareText,
  Percent,
} from "lucide-react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clinicas } from "@/db/schema";
import { primeiroNomeCliente } from "@/lib/cliente/auth";
import {
  atendimentosPorDia,
  configuracaoCliente,
  numerosInicio,
} from "@/lib/cliente/painel";
import {
  MINUTOS_POR_RESPOSTA,
  retornoDoMes,
  travadoSemWhatsapp,
} from "@/lib/cliente/recursos";
import { exigirCliente } from "@/lib/cliente/sessao";
import { FalarComSyn } from "./suporte";
import { WhatsappPrimeiro } from "./trava";
import { GraficoAtendimentos } from "./grafico-atendimentos";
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

/**
 * INÍCIO (refeito em 28/11/2026, pedido do Matheus): acolhedor e cabendo numa tela, sem rolar.
 * Em cima, as boas-vindas com a foto do WhatsApp da empresa e UMA frase verdadeira sobre o que a IA
 * fez (ou o próximo passo). No meio, em destaque, "O que a IA fez em <mês>" e "Respondidas pela IA"
 * (Mensagens hoje, Contatos novos e Tempo médio saíram em 28/11/2026, pedido do Breno). Embaixo, o gráfico.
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
  const [n, serie, cfg, retorno] = await Promise.all([
    numerosInicio(banco, c.clinicaId),
    atendimentosPorDia(banco, c.clinicaId, dias),
    configuracaoCliente(banco, c.clinicaId),
    retornoDoMes(banco, c.clinicaId),
  ]);
  const online = cfg?.whatsapp === "conectado";
  // pulou o QR e nunca conectou: boas-vindas + convite, sem números
  const travado = travadoSemWhatsapp(cfg, c.admin);
  const iaLigada = cfg?.modo === "ia";
  // 03/12/2026 (pedido do Matheus): a saudação é sempre para o CLIENTE, mesmo quando quem abriu é um
  // admin ou outro login: o responsável cadastrado na clínica (primeiro nome) ou, sem ele, o nome da empresa
  const [dono] = await banco
    .select({ responsavel: clinicas.responsavel })
    .from(clinicas)
    .where(eq(clinicas.id, c.clinicaId));
  const nome = primeiroNomeCliente(dono?.responsavel ?? "") || c.clinicaNome;
  const foto = cfg?.foto || c.fotoUrl;
  const mes = MESES[Number(retorno.mes.slice(5)) - 1];

  const retornoItens = [
    {
      valor: retorno.horasEconomizadas,
      casas: retorno.horasEconomizadas % 1 ? 1 : 0,
      sufixo: " h",
      rotulo: "economizadas (estimativa)",
      Icone: Clock3,
      cor: "#3b82f6",
      ajuda: `Estimativa: ${MINUTOS_POR_RESPOSTA} min por resposta da IA`,
    },
    {
      valor: retorno.semHumano,
      casas: 0,
      sufixo: "",
      rotulo: "resolvidas só pela IA",
      Icone: CheckCircle2,
      cor: "#22c55e",
      ajuda: "Conversas sem ninguém da equipe",
    },
    {
      valor: retorno.respostasIa,
      casas: 0,
      sufixo: "",
      rotulo: "mensagens da IA",
      Icone: MessageSquareText,
      cor: "#8b5cf6",
      ajuda: "Que a equipe não precisou escrever",
    },
  ];

  // a frase das boas-vindas: sempre verdadeira, com o próximo passo quando falta algo
  const frase = !online
    ? "Que bom ter você aqui! Falta só um passo para a IA começar a atender: conectar o WhatsApp da empresa."
    : !iaLigada
      ? "Seu WhatsApp está conectado e as mensagens já aparecem aqui. A IA ainda está desligada."
      : retorno.respostasIa > 0
        ? `Este mês a IA já respondeu ${retorno.respostasIa.toLocaleString("pt-BR")} ${retorno.respostasIa === 1 ? "mensagem" : "mensagens"} por você. Pode ficar tranquilo(a), ela está atendendo.`
        : "Tudo pronto! A IA está ligada e responde assim que alguém escrever no seu WhatsApp.";

  return (
    <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1">
      {/* boas-vindas */}
      <section className="syn-surgir relative overflow-hidden rounded-xl border border-linha bg-superficie px-5 py-5 sm:px-7">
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
                className={`size-[72px] rounded-full object-cover ring-4 ${online ? "ring-[#25d366]/60" : "ring-linha"}`}
              />
            ) : (
              <span
                className={`grid size-[72px] place-items-center rounded-full bg-marca text-[28px] font-bold text-white ring-4 ${online ? "ring-[#25d366]/60" : "ring-linha"}`}
              >
                {(nome[0] ?? "?").toUpperCase()}
              </span>
            )}
            <span
              className={`absolute right-0.5 bottom-0.5 size-4 rounded-full border-[3px] border-superficie ${online ? "bg-[#25d366]" : "bg-[#b4403a]"}`}
            />
          </Link>
          <div className="min-w-0 flex-1 basis-72">
            <p className="text-[13px] text-tinta-suave first-letter:uppercase">
              {hojeExtenso()} · {c.clinicaNome}
            </p>
            <h1 className="mt-0.5 font-titulo text-[24px] leading-tight font-semibold tracking-tight text-tinta sm:text-[28px]">
              {saudacao()}, {nome}!
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-tinta-media">
              {frase}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {travado ? null : !online ? (
              <Link
                href="/whatsapp"
                className="inline-flex items-center gap-2 rounded-full bg-marca px-5 py-2.5 text-[14px] font-semibold text-white "
              >
                Conectar WhatsApp <ArrowRight className="size-4" />
              </Link>
            ) : !iaLigada ? (
              <FalarComSyn
                mensagem={`Olá! Sou da ${c.clinicaNome} e quero ligar a IA no nosso WhatsApp.`}
              >
                Pedir para ligar a IA
              </FalarComSyn>
            ) : (
              <>
                <span className="inline-flex items-center gap-2 rounded-full border border-[#2f7d57]/40 bg-[#2f7d57]/10 px-3.5 py-1.5 text-[13px] font-semibold text-verde-suave">
                  <span className="syn-pulso size-2 rounded-full bg-[#2f7d57] text-[#2f7d57]/60" />{" "}
                  WhatsApp conectado
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-azul/40 bg-azul/10 px-3.5 py-1.5 text-[13px] font-semibold text-azul">
                  <Bot className="size-4" /> IA atendendo
                </span>
              </>
            )}
          </div>
        </div>
      </section>

      {travado ? (
        <WhatsappPrimeiro oQue="os seus números" clinicaNome={c.clinicaNome} />
      ) : (
        <>
          {/* o que a IA fez no mês + respondidas pela IA: quatro números numa faixa só */}
          <section className="cartao px-5 py-4 sm:px-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-titulo text-[15px] font-semibold text-tinta">
                O que a IA fez em {mes}
              </h2>
              <Link
                href="/relatorios"
                className="text-[13px] font-medium text-azul hover:underline"
              >
                Ver o relatório
              </Link>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {retornoItens.map(
                ({ valor, casas, sufixo, rotulo, ajuda, Icone, cor }) => (
                  <div
                    key={rotulo}
                    title={ajuda}
                    className="flex items-start gap-3 rounded-xl bg-superficie-2 px-3.5 py-3"
                  >
                    <span
                      className="grid size-10 shrink-0 place-items-center rounded-xl"
                      style={{ background: `${cor}22`, color: cor }}
                      aria-hidden
                    >
                      <Icone className="size-5" strokeWidth={2.2} />
                    </span>
                    <span>
                      <p className="font-titulo text-[28px] leading-none font-semibold tracking-tight text-tinta tabular-nums">
                        <Contador valor={valor} casas={casas} sufixo={sufixo} />
                      </p>
                      <p className="mt-1.5 text-[13px] text-tinta-media">
                        {rotulo}
                      </p>
                    </span>
                  </div>
                ),
              )}
              <div
                title="Das mensagens recebidas nos últimos 7 dias"
                className="flex items-start gap-3 rounded-xl bg-superficie-2 px-3.5 py-3"
              >
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f59e0b]/15 text-[#f59e0b]"
                  aria-hidden
                >
                  <Percent className="size-5" strokeWidth={2.2} />
                </span>
                <span>
                  <p className="font-titulo text-[28px] leading-none font-semibold tracking-tight text-tinta tabular-nums">
                    {n.taxaResposta.valor === null ? (
                      "—"
                    ) : (
                      <Contador valor={n.taxaResposta.valor} sufixo="%" />
                    )}
                  </p>
                  <p className="mt-1.5 text-[13px] text-tinta-media">
                    respondidas pela IA (7 dias)
                  </p>
                </span>
              </div>
            </div>
          </section>

          {/* gráfico */}
          <section className="cartao flex flex-col p-5 sm:px-7">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-titulo text-[15px] font-semibold text-tinta">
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
            <div className="mt-3 flex w-full items-center">
              <GraficoAtendimentos
                key={dias}
                pontos={serie.map((d, i) => ({
                  rotulo: rotuloDia(d.dia, dias === 7),
                  valor: d.n,
                  hoje: i === serie.length - 1,
                }))}
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
