import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp, ChartNoAxesColumn, ChevronDown, CircleCheck, Clock, Hourglass, MessageCircle, ShieldCheck, Smartphone, Sparkles, Users, Zap } from "lucide-react";
import { db } from "@/db";
import { primeiroNomeCliente } from "@/lib/cliente/auth";
import { atendimentosPorDia, canaisCliente, configuracaoCliente, numerosInicio } from "@/lib/cliente/painel";
import { contaNova, MINUTOS_POR_RESPOSTA, retornoDoMes } from "@/lib/cliente/recursos";
import { exigirCliente } from "@/lib/cliente/sessao";
import { FalarComSyn } from "./suporte";
import { FaixasDiagonais, GraficoLinha, Rosca, Sparkline } from "./ui";
import { Contador } from "./vivo";

const DIA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const rotuloDia = (d: string, curto: boolean) => (curto ? DIA_SEMANA[new Date(`${d}T12:00:00Z`).getUTCDay()] : `${d.slice(8)}/${d.slice(5, 7)}`);
const tempo = (s: number | null) => (s === null ? "—" : s < 60 ? `${s.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}s` : `${Math.round(s / 60)}min`);
const hojeExtenso = () => new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long" });

/** Variação (↑ 12%): só aparece quando há dados para comparar (conta nova ou pouco movimento = nada). */
function Variacao({ v }: { v: number | null }) {
  if (v === null || v === 0) return null;
  const sobe = v > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-sm font-semibold ${sobe ? "text-[#22c55e]" : "text-[#f59e0b]"}`} title="Comparado ao período anterior">
      {sobe ? <ArrowUp className="size-3.5" strokeWidth={3} /> : <ArrowDown className="size-3.5" strokeWidth={3} />}
      {Math.abs(v)}%
    </span>
  );
}

/** "Toque" no celular, "Clique" no computador. */
const Toque = () => (
  <>
    <span className="sm:hidden">Toque</span>
    <span className="hidden sm:inline">Clique</span>
  </>
);

/** Início do painel do cliente (layout "SYN"). */
export default async function InicioCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const dias = sp.dias === "30" ? 30 : 7;
  const banco = await db();
  const [n, serie, canais, cfg, retorno, nova] = await Promise.all([
    numerosInicio(banco, c.clinicaId),
    atendimentosPorDia(banco, c.clinicaId, dias),
    canaisCliente(banco, c.clinicaId),
    configuracaoCliente(banco, c.clinicaId),
    retornoDoMes(banco, c.clinicaId),
    contaNova(banco, c.clinicaId),
  ]);
  const online = cfg?.whatsapp === "conectado";
  const iaLigada = cfg?.modo === "ia";
  const nome = primeiroNomeCliente(c.nome);
  const inicial = (nome[0] ?? "?").toUpperCase();
  const mes = MESES[Number(retorno.mes.slice(5)) - 1];

  const cartoes = [
    { Icone: MessageCircle, cor: "text-[#3b82f6]", cheio: true, num: n.mensagensHoje.valor, texto: null, sufixo: "", variacao: n.mensagensHoje.variacao, rotulo: "Mensagens hoje", serie: n.mensagensHoje.serie },
    { Icone: Users, cor: "text-[#3b82f6]", cheio: true, num: n.contatosNovos.valor, texto: null, sufixo: "", variacao: n.contatosNovos.variacao, rotulo: "Contatos novos (7 dias)", serie: n.contatosNovos.serie },
    { Icone: Clock, cor: "text-[#3b82f6]", cheio: false, num: null, texto: tempo(n.tempoResposta.segundos), sufixo: "", variacao: null, rotulo: "Tempo médio de resposta", serie: n.tempoResposta.serie },
    { Icone: CircleCheck, cor: "text-[#22c55e]", cheio: false, num: n.taxaResposta.valor, texto: n.taxaResposta.valor === null ? "—" : null, sufixo: "%", variacao: null, rotulo: "Taxa de resposta da IA", serie: n.taxaResposta.serie },
  ];

  const retornoCartoes = [
    { Icone: Hourglass, valor: retorno.horasEconomizadas, casas: retorno.horasEconomizadas % 1 ? 1 : 0, sufixo: " h", rotulo: "Horas economizadas", ajuda: `Estimativa: ${MINUTOS_POR_RESPOSTA} min que alguém levaria em cada resposta.` },
    { Icone: ShieldCheck, valor: retorno.semHumano, casas: 0, sufixo: "", rotulo: "Resolvidos sem ninguém da equipe", ajuda: "Conversas em que só a IA precisou responder." },
    { Icone: Sparkles, valor: retorno.respostasIa, casas: 0, sufixo: "", rotulo: "Mensagens enviadas pela IA", ajuda: "Respostas que sua equipe não precisou escrever." },
  ];

  const botaoContorno = "inline-flex w-fit items-center gap-2 rounded-full border border-[#3b82f6]/70 bg-superficie/60 px-5 py-2 text-[13px] font-semibold text-tinta transition hover:border-[#60a5fa] hover:bg-superficie-2";

  return (
    <div className="space-y-5">
      <div className="syn-surgir flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta sm:text-[26px]">Olá, {nome || c.clinicaNome}!</h1>
          <p className="mt-1 text-sm text-tinta-suave first-letter:uppercase">
            {hojeExtenso()} · {c.clinicaNome}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-linha bg-superficie px-4 py-2 text-[13px] font-medium text-tinta" title={online ? "WhatsApp conectado" : "WhatsApp desconectado"}>
            <span className={`syn-pulso size-2.5 rounded-full ${online ? "bg-[#22c55e] text-[#22c55e]/60" : "bg-[#ef4444] text-[#ef4444]/60"}`} />
            {online ? "Sistema Online" : "WhatsApp desconectado"}
          </span>
          <Link
            href="/configuracoes"
            className="grid size-10 place-items-center overflow-hidden rounded-full bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] text-[15px] font-bold text-white shadow-[0_0_0_2px_#0b1228,0_0_0_3px_rgb(59_130_246/0.5)] transition hover:scale-105"
            title={c.nome}
          >
            {c.fotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto pequena do perfil
              <img src={c.fotoUrl} alt="" className="size-10 object-cover" />
            ) : (
              inicial
            )}
          </Link>
        </div>
      </div>

      {/* Passo 1: sem WhatsApp nada funciona */}
      {!online && (
        <div className="cartao flex flex-wrap items-center gap-x-4 gap-y-3 border-[#ef4444]/50 px-5 py-4 text-sm">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#ef4444]/15 text-vermelho-suave">
            <Smartphone className="size-5" />
          </span>
          <span className="min-w-0 flex-1 basis-64 text-tinta-media">
            <span className="mb-0.5 block text-[11px] font-bold tracking-wide text-vermelho-suave uppercase">Passo 1</span>
            <b className="text-tinta">Seu WhatsApp está desconectado.</b> Enquanto isso a IA não responde ninguém. <Toque /> em Conectar e aponte a câmera do celular para o QR Code.
          </span>
          <Link href="/whatsapp" className="syn-brilho inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-[#2f6bff] to-[#1d4ed8] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_6px_18px_-8px_rgb(37_99_235/0.9)]">
            Conectar WhatsApp <ArrowRight className="size-4" />
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cartoes.map(({ Icone, cor, cheio, num, texto, sufixo, variacao, rotulo, serie: s }) => (
          <div key={rotulo} className="cartao cartao-vivo relative overflow-hidden p-5">
            <Icone className={`size-8 ${cor}`} strokeWidth={2} fill={cheio ? "currentColor" : "none"} />
            <p className="mt-4 flex items-baseline gap-2">
              <span className="font-titulo text-[28px] leading-none font-bold text-tinta">{texto ?? <Contador valor={num ?? 0} sufixo={sufixo} />}</span>
              {!nova && <Variacao v={variacao} />}
            </p>
            <p className="mt-1.5 text-[13px] text-tinta-media">{rotulo}</p>
            <Sparkline valores={s} className="absolute right-3 bottom-4 h-11 w-[42%]" />
          </div>
        ))}
      </div>

      {/* Seu retorno: o que a IA já fez pela empresa neste mês */}
      <section className="cartao relative overflow-hidden p-5">
        <span aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-[#2563eb]/20 blur-3xl" />
        <div className="relative">
          <h2 className="flex items-center gap-2 font-titulo text-[16px] font-semibold text-tinta">
            <Zap className="size-5 text-[#f5b301]" fill="currentColor" /> Seu retorno em {mes}
          </h2>
          <p className="mt-0.5 text-xs text-tinta-suave">O que a IA já fez pela sua empresa neste mês.</p>
        </div>
        <div className="relative mt-4 grid gap-3 sm:grid-cols-3">
          {retornoCartoes.map(({ Icone, valor, casas, sufixo, rotulo, ajuda }) => (
            <div key={rotulo} className="rounded-xl border border-linha bg-superficie/70 p-4 transition hover:border-[#3b82f6]/50">
              <Icone className="size-5 text-azul" />
              <p className="mt-2 font-titulo text-[26px] leading-none font-bold text-tinta">
                <Contador valor={valor} casas={casas} sufixo={sufixo} />
              </p>
              <p className="mt-1.5 text-[13px] font-medium text-tinta">{rotulo}</p>
              <p className="mt-0.5 text-[11.5px] text-tinta-suave">{ajuda}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1.75fr_1fr_1.05fr]">
        <section className="cartao p-5 md:col-span-2 xl:col-span-1">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-titulo text-[15px] font-semibold text-tinta">
              <ChartNoAxesColumn className="size-6 text-[#3b82f6]" strokeWidth={2.4} /> Atendimentos nos últimos {dias} dias
            </h2>
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-1 rounded-lg border border-linha bg-superficie px-3 py-1.5 text-xs text-tinta transition hover:border-[#3b82f6]">
                {dias} dias <ChevronDown className="size-3.5" />
              </summary>
              <div className="syn-surgir absolute right-0 z-10 mt-1 w-28 overflow-hidden rounded-lg border border-linha bg-superficie text-xs shadow-xl">
                <Link href="/?dias=7" className="block px-3 py-2 hover:bg-realce">
                  7 dias
                </Link>
                <Link href="/?dias=30" className="block px-3 py-2 hover:bg-realce">
                  30 dias
                </Link>
              </div>
            </details>
          </div>
          <GraficoLinha key={dias} pontos={serie.map((d) => ({ rotulo: rotuloDia(d.dia, dias === 7), valor: d.n }))} />
        </section>

        <section className="cartao p-5">
          <h2 className="mb-4 font-titulo text-[17px] font-semibold text-tinta">Canais</h2>
          <Rosca itens={canais.map((x) => ({ nome: x.canal, pct: x.pct, cor: x.canal === "WhatsApp" ? "#2563eb" : "#8b5cf6" }))} />
          {canais.every((x) => x.pct === 0) && <p className="mt-3 text-center text-xs text-tinta-suave">Ainda não chegou nenhuma mensagem.</p>}
          <ul className="mt-6 space-y-3 text-[13px]">
            {canais.map((x) => (
              <li key={x.canal} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2.5 text-tinta">
                  <span className={`size-2.5 rounded-full ${x.canal === "WhatsApp" ? "bg-[#2563eb]" : "bg-[#8b5cf6]"}`} />
                  {x.canal}
                  {!x.ligado && <span className="text-[11px] text-tinta-suave">(em breve)</span>}
                </span>
                <span className="text-tinta tabular-nums">{x.ligado ? `${x.pct}%` : "—"}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Passo 2: a IA (depende do WhatsApp) */}
        <section className={`cartao relative flex min-h-64 flex-col overflow-hidden p-5 ${online && iaLigada ? "border-[#3b82f6]/35" : "border-[#f59e0b]/35"}`}>
          <FaixasDiagonais />
          <div className="relative flex flex-1 flex-col">
            <Zap className={`size-8 ${online && iaLigada ? "text-[#3b82f6]" : "text-[#f59e0b]"}`} fill="currentColor" />
            {!online ? (
              <>
                <span className="mt-4 text-[11px] font-bold tracking-wide text-laranja-suave uppercase">Passo 2</span>
                <h2 className="mt-1 font-titulo text-[19px] leading-snug font-semibold text-tinta">Conecte o WhatsApp primeiro para ativar a IA</h2>
                <p className="mt-3 max-w-[16rem] text-[13px] leading-relaxed text-tinta-media">A IA responde pelo seu WhatsApp. Assim que ele estiver conectado, ela começa a atender.</p>
                <Link href="/whatsapp" className={`mt-6 ${botaoContorno}`}>
                  Conectar WhatsApp <ArrowRight className="size-4" />
                </Link>
              </>
            ) : iaLigada ? (
              <>
                <h2 className="mt-5 font-titulo text-[19px] leading-snug font-semibold text-tinta">
                  IA ativa e<br />
                  pronta para atender!
                </h2>
                <p className="mt-3 max-w-[16rem] text-[13px] leading-relaxed text-tinta-media">Sua inteligência artificial já está respondendo seus clientes automaticamente.</p>
                <Link href="/automacoes" className={`mt-6 ${botaoContorno}`}>
                  Personalizar IA <ArrowRight className="size-4" />
                </Link>
              </>
            ) : (
              <>
                <h2 className="mt-5 font-titulo text-[19px] leading-snug font-semibold text-tinta">A IA está desligada</h2>
                <p className="mt-3 max-w-[16rem] text-[13px] leading-relaxed text-tinta-media">Seu WhatsApp está conectado e as mensagens estão sendo guardadas, mas a IA ainda não responde. Peça para a SYN ligar.</p>
                <div className="mt-6">
                  <FalarComSyn mensagem={`Olá! Sou da ${c.clinicaNome} e quero ligar a IA no nosso WhatsApp.`}>Pedir para ligar a IA</FalarComSyn>
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
