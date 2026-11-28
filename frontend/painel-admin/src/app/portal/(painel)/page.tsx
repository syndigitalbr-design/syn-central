import Link from "next/link";
import {
  ArrowRight,
  Bot,
  ChartNoAxesColumn,
  CircleCheck,
  Hourglass,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { db } from "@/db";
import { primeiroNomeCliente } from "@/lib/cliente/auth";
import {
  atendimentosPorDia,
  canaisCliente,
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
import { GraficoLinha, Sparkline } from "./ui";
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
  const [n, serie, canais, cfg, retorno] = await Promise.all([
    numerosInicio(banco, c.clinicaId),
    atendimentosPorDia(banco, c.clinicaId, dias),
    canaisCliente(banco, c.clinicaId),
    configuracaoCliente(banco, c.clinicaId),
    retornoDoMes(banco, c.clinicaId),
  ]);
  const online = cfg?.whatsapp === "conectado";
  // pulou o QR e nunca conectou: boas-vindas + convite, sem números
  const travado = travadoSemWhatsapp(cfg, c.admin);
  const iaLigada = cfg?.modo === "ia";
  const nome = primeiroNomeCliente(c.nome) || c.clinicaNome;
  const foto = cfg?.foto || c.fotoUrl;
  const mes = MESES[Number(retorno.mes.slice(5)) - 1];
  const whats = canais.find((x) => x.canal === "WhatsApp");

  const retornoItens = [
    {
      Icone: Hourglass,
      valor: retorno.horasEconomizadas,
      casas: retorno.horasEconomizadas % 1 ? 1 : 0,
      sufixo: " h",
      rotulo: "economizadas",
      ajuda: `Estimativa: ${MINUTOS_POR_RESPOSTA} min por resposta da IA`,
    },
    {
      Icone: ShieldCheck,
      valor: retorno.semHumano,
      casas: 0,
      sufixo: "",
      rotulo: "resolvidas só pela IA",
      ajuda: "Conversas sem ninguém da equipe",
    },
    {
      Icone: Sparkles,
      valor: retorno.respostasIa,
      casas: 0,
      sufixo: "",
      rotulo: "mensagens da IA",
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
    <div className="flex flex-col gap-4 lg:min-h-[calc(100dvh-6.6rem)]">
      {/* boas-vindas */}
      <section className="syn-surgir relative overflow-hidden rounded-[22px] border border-linha bg-gradient-to-br from-[#2563eb]/12 via-superficie to-[#22c55e]/8 px-5 py-5 sm:px-7">
        <span
          aria-hidden
          className="pointer-events-none absolute -top-20 -right-10 size-64 rounded-full bg-[#3b82f6]/15 blur-3xl"
        />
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
                className={`grid size-[72px] place-items-center rounded-full bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] text-[28px] font-bold text-white ring-4 ${online ? "ring-[#25d366]/60" : "ring-linha"}`}
              >
                {(nome[0] ?? "?").toUpperCase()}
              </span>
            )}
            <span
              className={`absolute right-0.5 bottom-0.5 size-4 rounded-full border-[3px] border-superficie ${online ? "bg-[#25d366]" : "bg-[#ef4444]"}`}
            />
          </Link>
          <div className="min-w-0 flex-1 basis-72">
            <p className="text-[13px] text-tinta-suave first-letter:uppercase">
              {hojeExtenso()} · {c.clinicaNome}
            </p>
            <h1 className="mt-0.5 font-titulo text-[24px] leading-tight font-semibold tracking-tight text-tinta sm:text-[28px]">
              {saudacao()}, {nome}!{" "}
              <span className="inline-block origin-[70%_70%] animate-[syn-acenar_1.6s_ease-in-out_1]">
                👋
              </span>
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-tinta-media">
              {frase}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {travado ? null : !online ? (
              <Link
                href="/whatsapp"
                className="syn-brilho inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-[#2f6bff] to-[#1d4ed8] px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_22px_-10px_rgb(37_99_235/0.9)]"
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
                <span className="inline-flex items-center gap-2 rounded-full border border-[#22c55e]/40 bg-[#22c55e]/10 px-3.5 py-1.5 text-[13px] font-semibold text-verde-suave">
                  <span className="syn-pulso size-2 rounded-full bg-[#22c55e] text-[#22c55e]/60" />{" "}
                  WhatsApp conectado
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-[#3b82f6]/40 bg-[#2563eb]/10 px-3.5 py-1.5 text-[13px] font-semibold text-azul">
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
          {/* em destaque: o que a IA fez no mês (28/11/2026) + respondidas pela IA */}
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <section className="syn-surgir relative overflow-hidden rounded-[22px] border border-[#f5b301]/40 bg-gradient-to-br from-[#f5b301]/14 via-superficie to-[#2563eb]/10 p-5 shadow-[0_18px_40px_-28px_rgb(217_154_0/0.8)] sm:p-6">
              <span aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-[#f5b301]/20 blur-3xl" />
              <div className="relative flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-titulo text-[18px] font-semibold tracking-tight text-tinta sm:text-[20px]">
                  <span className="grid size-9 place-items-center rounded-xl bg-[#f5b301]/20">
                    <Zap className="size-5 text-[#f5b301]" fill="currentColor" />
                  </span>
                  O que a IA fez em {mes}
                </h2>
                <Link href="/relatorios" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-azul hover:underline">
                  Ver o relatório <ArrowRight className="size-3.5" />
                </Link>
              </div>
              <ul className="relative mt-4 grid gap-3 sm:grid-cols-3">
                {retornoItens.map(({ Icone, valor, casas, sufixo, rotulo, ajuda }) => (
                  <li key={rotulo} className="cartao-vivo rounded-2xl border border-linha bg-superficie/85 px-4 py-4 backdrop-blur">
                    <span className="grid size-10 place-items-center rounded-xl bg-[#2563eb]/10">
                      <Icone className="size-5 text-azul" />
                    </span>
                    <p className="mt-3 font-titulo text-[32px] leading-none font-bold tracking-tight text-tinta">
                      <Contador valor={valor} casas={casas} sufixo={sufixo} />
                    </p>
                    <p className="mt-1.5 text-[14px] font-semibold text-tinta">{rotulo}</p>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-tinta-suave">{ajuda}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="cartao cartao-vivo relative flex flex-col justify-between overflow-hidden p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#16a34a]/10 text-[#16a34a]">
                  <CircleCheck className="size-5" />
                </span>
                <h2 className="font-titulo text-[15px] font-semibold text-tinta">Respondidas pela IA</h2>
              </div>
              <p className="mt-4 font-titulo text-[44px] leading-none font-bold tracking-tight text-tinta">
                {n.taxaResposta.valor === null ? "—" : <Contador valor={n.taxaResposta.valor} sufixo="%" />}
              </p>
              <p className="mt-1.5 text-[12.5px] text-tinta-suave">das mensagens recebidas nos últimos 7 dias tiveram resposta da IA</p>
              <Sparkline valores={n.taxaResposta.serie} className="pointer-events-none mt-3 h-12 w-full opacity-80" />
            </section>
          </div>

          {/* gráfico */}
          <section className="cartao flex flex-1 flex-col p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-titulo text-[15px] font-semibold text-tinta">
                <ChartNoAxesColumn className="size-5 text-[#3b82f6]" strokeWidth={2.4} /> Atendimentos por dia
              </h2>
              <div role="tablist" className="flex rounded-full border border-linha bg-superficie-2 p-0.5 text-xs">
                {[7, 30].map((d) => (
                  <Link
                    key={d}
                    href={d === 7 ? "/" : "/?dias=30"}
                    aria-current={dias === d ? "true" : undefined}
                    className={`rounded-full px-3 py-1 font-medium transition ${dias === d ? "bg-[#2563eb] text-white" : "text-tinta-media hover:text-tinta"}`}
                  >
                    {d} dias
                  </Link>
                ))}
              </div>
            </div>
            <div className="mx-auto flex w-full max-w-[820px] flex-1 items-center">
              <GraficoLinha key={dias} pontos={serie.map((d) => ({ rotulo: rotuloDia(d.dia, dias === 7), valor: d.n }))} />
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-tinta-suave">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#25d366]" /> WhatsApp {whats && whats.pct > 0 ? `${whats.pct}% das mensagens` : ""}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#8b5cf6]" /> Instagram (em breve)
              </span>
            </p>
          </section>
        </>
      )}
    </div>
  );
}
