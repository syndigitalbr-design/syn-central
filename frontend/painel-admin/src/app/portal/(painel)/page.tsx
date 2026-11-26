import Link from "next/link";
import { ArrowRight, ArrowUp, ArrowDown, ChartNoAxesColumn, ChevronDown, CircleCheck, Clock, MessageCircle, Users, Zap } from "lucide-react";
import { db } from "@/db";
import { primeiroNomeCliente } from "@/lib/cliente/auth";
import { atendimentosPorDia, canaisCliente, configuracaoCliente, numerosInicio } from "@/lib/cliente/painel";
import { exigirCliente } from "@/lib/cliente/sessao";
import { FaixasDiagonais, GraficoLinha, Rosca, Sparkline } from "./ui";

const DIA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const rotuloDia = (d: string, curto: boolean) => (curto ? DIA_SEMANA[new Date(`${d}T12:00:00Z`).getUTCDay()] : `${d.slice(8)}/${d.slice(5, 7)}`);
const tempo = (s: number | null) => (s === null ? "—" : s < 60 ? `${s.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}s` : `${Math.round(s / 60)}min`);

/** Selo verde/vermelho da variação (↑ 12%). */
function Variacao({ v }: { v: number | null }) {
  if (v === null || v === 0) return null;
  const sobe = v > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-sm font-semibold ${sobe ? "text-[#22c55e]" : "text-[#ef4444]"}`}>
      {sobe ? <ArrowUp className="size-3.5" strokeWidth={3} /> : <ArrowDown className="size-3.5" strokeWidth={3} />}
      {Math.abs(v)}%
    </span>
  );
}

/** Início do painel do cliente (layout "SYN"). */
export default async function InicioCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const dias = sp.dias === "30" ? 30 : 7;
  const banco = await db();
  const [n, serie, canais, cfg] = await Promise.all([
    numerosInicio(banco, c.clinicaId),
    atendimentosPorDia(banco, c.clinicaId, dias),
    canaisCliente(banco, c.clinicaId),
    configuracaoCliente(banco, c.clinicaId),
  ]);
  const online = cfg?.whatsapp === "conectado";
  const iaLigada = cfg?.modo === "ia";
  const inicial = (primeiroNomeCliente(c.nome)[0] ?? "?").toUpperCase();

  const cartoes = [
    { Icone: MessageCircle, cor: "text-[#3b82f6]", cheio: true, valor: n.mensagensHoje.valor.toLocaleString("pt-BR"), variacao: n.mensagensHoje.variacao, rotulo: "Mensagens hoje", serie: n.mensagensHoje.serie },
    { Icone: Users, cor: "text-[#3b82f6]", cheio: true, valor: n.contatosNovos.valor.toLocaleString("pt-BR"), variacao: n.contatosNovos.variacao, rotulo: "Contatos novos", serie: n.contatosNovos.serie },
    { Icone: Clock, cor: "text-[#3b82f6]", cheio: false, valor: tempo(n.tempoResposta.segundos), variacao: null, rotulo: "Tempo médio de resposta", serie: n.tempoResposta.serie },
    { Icone: CircleCheck, cor: "text-[#22c55e]", cheio: false, valor: n.taxaResposta.valor === null ? "—" : `${n.taxaResposta.valor}%`, variacao: null, rotulo: "Taxa de resposta da IA", serie: n.taxaResposta.serie },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta sm:text-[26px]">Olá, bem-vindo de volta!</h1>
          <p className="mt-1 text-sm text-tinta-suave">Confira o desempenho do seu atendimento hoje.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-linha bg-superficie px-4 py-2 text-[13px] font-medium text-tinta" title={online ? "WhatsApp conectado" : "WhatsApp desconectado"}>
            <span className={`size-2.5 rounded-full ${online ? "bg-[#22c55e] shadow-[0_0_8px_#22c55e]" : "bg-[#ef4444] shadow-[0_0_8px_#ef4444]"}`} />
            {online ? "Sistema Online" : "WhatsApp desconectado"}
          </span>
          <Link href="/configuracoes" className="grid size-10 place-items-center overflow-hidden rounded-full bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] text-[15px] font-bold text-white shadow-[0_0_0_2px_var(--superficie),0_0_0_3px_rgb(59_130_246/0.5)]" title={c.nome}>
            {c.fotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto pequena do perfil
              <img src={c.fotoUrl} alt="" className="size-10 object-cover" />
            ) : (
              inicial
            )}
          </Link>
        </div>
      </div>

      {!online && (
        <Link href="/whatsapp" className="cartao flex items-center justify-between gap-3 border-[#ef4444]/50 px-5 py-4 text-sm">
          <span>
            <b className="text-vermelho-suave">Seu WhatsApp está desconectado.</b> Enquanto isso a IA não responde. Toque aqui para conectar de novo.
          </span>
          <ArrowRight className="size-5 shrink-0 text-vermelho-suave" />
        </Link>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cartoes.map(({ Icone, cor, cheio, valor, variacao, rotulo, serie: s }) => (
          <div key={rotulo} className="cartao relative overflow-hidden p-5">
            <Icone className={`size-8 ${cor}`} strokeWidth={2} fill={cheio ? "currentColor" : "none"} />
            <p className="mt-4 flex items-baseline gap-2">
              <span className="font-titulo text-[28px] leading-none font-bold text-tinta tabular-nums">{valor}</span>
              <Variacao v={variacao} />
            </p>
            <p className="mt-1.5 text-[13px] text-tinta-media">{rotulo}</p>
            <Sparkline valores={s} className="absolute right-3 bottom-4 h-11 w-[42%]" />
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.75fr_1fr_1.05fr]">
        <section className="cartao p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-titulo text-[15px] font-semibold text-tinta">
              <ChartNoAxesColumn className="size-6 text-[#3b82f6]" strokeWidth={2.4} /> Atendimentos nos últimos {dias} dias
            </h2>
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-1 rounded-lg border border-linha bg-superficie px-3 py-1.5 text-xs text-tinta">
                {dias} dias <ChevronDown className="size-3.5" />
              </summary>
              <div className="absolute right-0 z-10 mt-1 w-28 overflow-hidden rounded-lg border border-linha bg-superficie text-xs">
                <Link href="/?dias=7" className="block px-3 py-2 hover:bg-realce">
                  7 dias
                </Link>
                <Link href="/?dias=30" className="block px-3 py-2 hover:bg-realce">
                  30 dias
                </Link>
              </div>
            </details>
          </div>
          <GraficoLinha pontos={serie.map((d) => ({ rotulo: rotuloDia(d.dia, dias === 7), valor: d.n }))} />
        </section>

        <section className="cartao p-5">
          <h2 className="mb-4 font-titulo text-[17px] font-semibold text-tinta">Canais</h2>
          <Rosca itens={canais.map((x) => ({ nome: x.canal, pct: x.pct, cor: x.canal === "WhatsApp" ? "#2563eb" : "#8b5cf6" }))} />
          <ul className="mt-6 space-y-3 text-[13px]">
            {canais.map((x) => (
              <li key={x.canal} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2.5 text-tinta">
                  <span className={`size-2.5 rounded-full ${x.canal === "WhatsApp" ? "bg-[#2563eb]" : "bg-[#8b5cf6]"}`} />
                  {x.canal}
                  {!x.ligado && <span className="text-[11px] text-tinta-suave">(em breve)</span>}
                </span>
                <span className="text-tinta tabular-nums">{x.pct}%</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="cartao relative flex min-h-64 flex-col overflow-hidden border-[#3b82f6]/35 p-5">
          <FaixasDiagonais />
          <div className="relative flex flex-1 flex-col">
            <Zap className="size-8 text-[#3b82f6]" fill="currentColor" />
            <h2 className="mt-5 font-titulo text-[19px] leading-snug font-semibold text-tinta">
              {iaLigada ? (
                <>
                  IA ativa e<br />
                  pronta para atender!
                </>
              ) : (
                <>
                  IA desligada
                  <br />
                  no momento
                </>
              )}
            </h2>
            <p className="mt-3 max-w-[16rem] text-[13px] leading-relaxed text-tinta-media">
              {iaLigada ? "Sua inteligência artificial já está respondendo seus clientes automaticamente." : "As mensagens estão sendo guardadas, mas a IA não está respondendo. Fale com a SYN para ligar."}
            </p>
            <Link href="/automacoes" className="mt-6 inline-flex w-fit items-center gap-2 rounded-full border border-[#3b82f6]/70 bg-superficie/60 px-5 py-2 text-[13px] font-semibold text-tinta transition hover:border-[#60a5fa] hover:bg-superficie-2">
              Personalizar IA <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
