import Link from "next/link";
import { Bot, Clock, MessageCircleReply, Moon, Timer } from "lucide-react";
import { db } from "@/db";
import { configuracaoCliente, resumoHorarios } from "@/lib/cliente/painel";
import { exigirCliente } from "@/lib/cliente/sessao";
import { CabecalhoTela, FaixasDiagonais } from "../ui";
import { FalarComSyn } from "../suporte";

/**
 * Automações IA (layout SYN): o que a IA faz sozinha por esta empresa. Para ver; quem ajusta o
 * jeito da IA é a SYN (horário e "responder fora do horário" ficam em Configurações).
 */
export default async function AutomacoesCliente() {
  const c = await exigirCliente();
  const cfg = await configuracaoCliente(await db(), c.clinicaId);
  const iaLigada = cfg?.modo === "ia";
  const horarios = resumoHorarios(cfg?.horarios);
  const itens: { Icone: typeof Bot; titulo: string; texto: string; ligado: boolean; href?: string }[] = [
    {
      Icone: Bot,
      titulo: "Atendimento com IA",
      texto: iaLigada ? "A IA responde sozinha as mensagens do seu WhatsApp, tira dúvidas e passa para a equipe quando precisa." : "Desligado. As mensagens ficam guardadas, mas a IA não responde.",
      ligado: iaLigada,
    },
    {
      Icone: Timer,
      titulo: "Tempo para responder",
      texto: `Espera ${cfg?.esperaSegundos ?? 5} segundos depois da última mensagem do cliente, para responder tudo de uma vez (como uma pessoa faria).`,
      ligado: iaLigada,
    },
    {
      Icone: MessageCircleReply,
      titulo: "Follow-up com IA",
      texto: cfg?.followupLigado
        ? `Quando o cliente para de responder, a IA retoma a conversa depois de ${cfg.followupHoras} h (no máximo ${cfg.followupMax}x seguidas).`
        : "Desligado. Peça para a SYN ligar se quiser que a IA retome conversas paradas.",
      ligado: !!cfg?.followupLigado,
    },
    {
      Icone: Clock,
      titulo: "Horário de atendimento",
      texto: horarios.length ? horarios.map((h) => `${h.dias}: ${h.horas}`).join(" · ") : "Todos os dias, o dia todo.",
      ligado: true,
      href: "/configuracoes",
    },
    {
      Icone: Moon,
      titulo: "Responder fora do horário",
      texto: cfg?.responderForaHorario ? "Ligado: a IA responde mesmo fora do horário." : "Desligado: fora do horário a IA não responde.",
      ligado: !!cfg?.responderForaHorario,
      href: "/configuracoes",
    },
  ];
  return (
    <div>
      <CabecalhoTela titulo="Automações IA" subtitulo="O que a sua IA faz sozinha." direita={<FalarComSyn mensagem={`Olá! Sou da ${c.clinicaNome} e quero ajustar o jeito da nossa IA.`}>Pedir ajuste na IA</FalarComSyn>} />
      <div className="grid gap-4 md:grid-cols-2">
        {itens.map(({ Icone, titulo, texto, ligado, href }) => (
          <section key={titulo} className="cartao cartao-vivo relative overflow-hidden p-5">
            {titulo === "Atendimento com IA" && <FaixasDiagonais />}
            <div className="relative flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-linha bg-superficie-2 text-azul">
                <Icone className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-tinta">
                  {titulo}
                  <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${ligado ? "bg-[#22c55e]/15 text-verde-suave" : "bg-realce text-tinta-suave"}`}>{ligado ? "Ativo" : "Desligado"}</span>
                </p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-tinta-media">{texto}</p>
                {href && (
                  <Link href={href} className="mt-3 inline-block text-xs font-semibold text-azul hover:underline">
                    Ajustar em Configurações →
                  </Link>
                )}
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
