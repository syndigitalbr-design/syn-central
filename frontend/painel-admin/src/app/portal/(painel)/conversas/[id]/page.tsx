import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bot, PauseCircle } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { db } from "@/db";
import { conversasPainel } from "@/lib/cliente/painel";
import { estadoConversa } from "@/lib/cliente/recursos";
import { historicoDoContato } from "@/lib/conversas";
import { telefone } from "@/lib/formato";
import { exigirCliente } from "@/lib/cliente/sessao";
import { FotoContato } from "../../ui";
import { RolarParaFim } from "../../vivo";
import { SeloStatus } from "../status";
import { acaoDevolverIa, acaoPausarIa, acaoResolver } from "./acoes";

const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const dia = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long" });

/**
 * Uma conversa: o contato à esquerda, a IA e a equipe à direita. Botões (26/11/2026): responder pelo
 * WhatsApp, "Vou atender eu" (pausa a IA 12 h), "Devolver para a IA" e "Marcar como resolvida".
 */
export default async function ConversaCliente({ params }: { params: Promise<{ id: string }> }) {
  const c = await exigirCliente();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const banco = await db();
  // só abre se o contato for desta clínica
  const { lista } = await conversasPainel(banco, c.clinicaId, "todas");
  const atual = lista.find((x) => x.id === id);
  if (!atual) notFound();
  const [historico, estado] = await Promise.all([historicoDoContato(banco, { tipo: "clinica", id: c.clinicaId }, id), estadoConversa(banco, c.clinicaId, id)]);
  const grupo = atual.telefone.endsWith("@g.us");
  const linkWhats = grupo ? null : `https://wa.me/${atual.telefone.replace(/\D/g, "")}`;
  return (
    <div className="space-y-4">
      <Link href="/conversas" className="inline-flex items-center gap-1.5 text-xs text-tinta-media transition hover:-translate-x-0.5 hover:text-tinta">
        <ArrowLeft className="size-3.5" /> Voltar para as conversas
      </Link>
      <section className="cartao flex h-[calc(100dvh-11rem)] min-h-[28rem] flex-col overflow-hidden">
        <header className="flex flex-wrap items-center gap-3 border-b border-linha px-5 py-4">
          <FotoContato foto={atual.foto} className="size-10" />
          <div className="min-w-0 flex-1 basis-40">
            <p className="truncate font-semibold text-tinta">{atual.nome || telefone(atual.telefone)}</p>
            <p className="text-xs text-tinta-suave">{grupo ? "Grupo" : telefone(atual.telefone)}</p>
          </div>
          <SeloStatus status={atual.status} />
        </header>

        {/* o que dá para fazer nesta conversa */}
        <div className="syn-acoes flex flex-wrap items-start gap-2 border-b border-linha bg-superficie/60 px-5 py-3">
          {linkWhats && (
            <a
              href={linkWhats}
              target="_blank"
              rel="noreferrer"
              className="syn-brilho inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-[#22c55e] to-[#15803d] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_6px_18px_-8px_rgb(34_197_94/0.8)]"
            >
              Responder no WhatsApp
            </a>
          )}
          {estado.aberta &&
            (estado.pausadaAte ? (
              <Formulario acao={acaoDevolverIa.bind(null, id)} textoBotao="Devolver para a IA" textoEnviando="Devolvendo…" variante="secundario" className="flex flex-col gap-1" />
            ) : (
              <Formulario acao={acaoPausarIa.bind(null, id)} textoBotao="Vou atender eu (pausar a IA)" textoEnviando="Pausando…" variante="secundario" className="flex flex-col gap-1" />
            ))}
          {estado.aberta && (
            <Formulario
              acao={acaoResolver.bind(null, id)}
              textoBotao="Marcar como resolvida"
              textoEnviando="Salvando…"
              variante="discreto"
              className="flex flex-col gap-1"
              confirmar="Marcar esta conversa como resolvida? Se a pessoa escrever de novo, abre uma conversa nova."
            />
          )}
        </div>
        {estado.pausadaAte && (
          <p className="flex items-center gap-2 border-b border-linha bg-[#f59e0b]/10 px-5 py-2.5 text-[13px] text-laranja-suave">
            <PauseCircle className="size-4 shrink-0" /> A IA está pausada nesta conversa até {hora(estado.pausadaAte)}. Quem responde é a sua equipe.
          </p>
        )}

        <ol id="lista-mensagens" className="flex-1 space-y-2 overflow-y-auto px-4 py-5 sm:px-6">
          {historico.length === 0 && <li className="py-10 text-center text-sm text-tinta-suave">Nenhuma mensagem ainda.</li>}
          {historico.map((m, i) => {
            const novoDia = i === 0 || dia(historico[i - 1].criadaEm) !== dia(m.criadaEm);
            const deles = m.origem === "paciente";
            return (
              <li key={m.id}>
                {novoDia && (
                  <p className="my-3 text-center">
                    <span className="rounded-full border border-linha bg-superficie px-3 py-1 text-[11px] font-medium text-tinta-suave first-letter:uppercase">{dia(m.criadaEm)}</span>
                  </p>
                )}
                <div className={`syn-bolha flex ${deles ? "justify-start" : "justify-end"}`}>
                  <div
                    className={`min-w-0 max-w-[85%] rounded-2xl px-4 py-2.5 text-[14px] shadow-[0_6px_20px_-14px_rgb(0_0_0/0.8)] sm:max-w-[70%] ${
                      deles
                        ? "rounded-bl-md border border-linha bg-superficie-2 text-tinta"
                        : m.origem === "ia"
                          ? "rounded-br-md bg-gradient-to-b from-[#2f6bff] to-[#1d4ed8] text-white"
                          : "rounded-br-md border border-[#22c55e]/40 bg-[#22c55e]/10 text-tinta"
                    }`}
                  >
                    {!deles && (
                      <p className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold opacity-75">
                        {m.origem === "ia" ? (
                          <>
                            <Bot className="size-3" /> IA
                          </>
                        ) : (
                          m.autorNome || "Sua equipe"
                        )}
                      </p>
                    )}
                    {/* wrap-anywhere: link ou palavra enorme (ex.: endereço do ERP) quebra dentro do balão no celular */}
                    <p className="whitespace-pre-wrap wrap-anywhere">{m.texto}</p>
                    <p className="mt-0.5 text-right text-[10.5px] opacity-60">{hora(m.criadaEm)}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <RolarParaFim alvo="lista-mensagens" />
      </section>
    </div>
  );
}
