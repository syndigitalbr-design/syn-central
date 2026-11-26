import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bot } from "lucide-react";
import { db } from "@/db";
import { conversasPainel } from "@/lib/cliente/painel";
import { historicoDoContato } from "@/lib/conversas";
import { telefone } from "@/lib/formato";
import { exigirCliente } from "@/lib/cliente/sessao";
import { FotoContato } from "../../ui";
import { SeloStatus } from "../status";

const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const dia = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long" });

/** Uma conversa (só leitura): o contato à esquerda, a IA e a equipe à direita. */
export default async function ConversaCliente({ params }: { params: Promise<{ id: string }> }) {
  const c = await exigirCliente();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const banco = await db();
  // só abre se o contato for desta clínica
  const { lista } = await conversasPainel(banco, c.clinicaId, "todas");
  const atual = lista.find((x) => x.id === id);
  if (!atual) notFound();
  const historico = await historicoDoContato(banco, { tipo: "clinica", id: c.clinicaId }, id);
  return (
    <div className="space-y-4">
      <Link href="/conversas" className="inline-flex items-center gap-1.5 text-xs text-tinta-media hover:text-tinta">
        <ArrowLeft className="size-3.5" /> Voltar para as conversas
      </Link>
      <section className="cartao flex min-h-[70dvh] flex-col overflow-hidden">
        <header className="flex items-center gap-3 border-b border-linha px-5 py-4">
          <FotoContato foto={atual.foto} className="size-10" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-tinta">{atual.nome || telefone(atual.telefone)}</p>
            <p className="text-xs text-tinta-suave">{atual.telefone.endsWith("@g.us") ? "Grupo" : telefone(atual.telefone)}</p>
          </div>
          <SeloStatus status={atual.status} />
        </header>
        <ol className="flex-1 space-y-2 overflow-y-auto px-4 py-5 sm:px-6">
          {historico.map((m, i) => {
            const novoDia = i === 0 || dia(historico[i - 1].criadaEm) !== dia(m.criadaEm);
            const deles = m.origem === "paciente";
            return (
              <li key={m.id}>
                {novoDia && <p className="my-3 text-center text-[11px] font-medium text-tinta-suave first-letter:uppercase">{dia(m.criadaEm)}</p>}
                <div className={`flex ${deles ? "justify-start" : "justify-end"}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-[14px] sm:max-w-[70%] ${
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
                    <p className="break-words whitespace-pre-wrap">{m.texto}</p>
                    <p className="mt-0.5 text-right text-[10.5px] opacity-60">{hora(m.criadaEm)}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
