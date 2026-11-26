import Link from "next/link";
import { ArrowLeft, Bot, UserRound } from "lucide-react";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { contatosCliente } from "@/lib/cliente/dados";
import { historicoDoContato } from "@/lib/conversas";
import { telefone } from "@/lib/formato";

const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const dia = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long" });
const curto = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }) : "");

/**
 * Conversas do cliente: lista à esquerda, histórico à direita (no celular, um de cada vez).
 * Só para acompanhar; quem mexe no atendimento é a SYN, pelo admin.
 */
export default async function ConversasCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const escolhido = typeof sp.contato === "string" && /^[0-9a-f-]{36}$/i.test(sp.contato) ? sp.contato : null;
  const banco = await db();
  const contatos = await contatosCliente(banco, c.clinicaId);
  // o histórico só sai se o contato for DESTA clínica (historicoDoContato confere o dono)
  const atual = escolhido ? contatos.find((x) => x.id === escolhido) ?? null : null;
  const historico = atual ? await historicoDoContato(banco, { tipo: "clinica", id: c.clinicaId }, atual.id) : [];

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
      <section className={`cartao overflow-hidden ${atual ? "hidden lg:block" : ""}`}>
        <h1 className="border-b border-linha px-5 py-4 font-titulo text-lg font-extrabold">Conversas</h1>
        {contatos.length === 0 ? (
          <p className="p-5 text-tinta-suave">Nenhuma conversa ainda.</p>
        ) : (
          <ul className="max-h-[70dvh] divide-y divide-linha overflow-y-auto">
            {contatos.map((x) => (
              <li key={x.id}>
                <Link
                  href={`/conversas?contato=${x.id}`}
                  scroll={false}
                  className={`flex items-center gap-3 px-4 py-3 transition hover:bg-superficie-2 ${x.id === atual?.id ? "bg-superficie-2" : ""}`}
                >
                  {x.foto ? (
                    // eslint-disable-next-line @next/next/no-img-element -- foto pequena do contato
                    <img src={x.foto} alt="" className="size-10 rounded-full object-cover" />
                  ) : (
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-acao/20 text-tinta">
                      <UserRound className="size-5" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <b className="truncate">{x.nome || x.telefone}</b>
                      <span className="shrink-0 text-xs text-tinta-suave">{curto(x.ultimaEm)}</span>
                    </span>
                    <span className="block truncate text-sm text-tinta-suave">{x.ultimoTexto ?? ""}</span>
                    {x.transferida && <span className="mt-1 inline-block rounded-full bg-acao/20 px-2 text-[11px] font-bold text-tinta">esperando alguém da equipe</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`cartao flex min-h-[60dvh] flex-col overflow-hidden ${atual ? "" : "hidden lg:flex"}`}>
        {!atual ? (
          <div className="grid flex-1 place-items-center p-8 text-center text-tinta-suave">Escolha uma conversa para ver as mensagens.</div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-linha px-5 py-4">
              <Link href="/conversas" className="-ml-2 rounded-full p-2 hover:bg-superficie-2 lg:hidden" aria-label="Voltar">
                <ArrowLeft className="size-5" />
              </Link>
              <div className="min-w-0">
                <p className="truncate font-extrabold">{atual.nome || atual.telefone}</p>
                <p className="text-xs text-tinta-suave">
                  {atual.telefone.endsWith("@g.us") ? "Grupo" : telefone(atual.telefone)} · {atual.iaLigada ? "IA atendendo este contato" : "IA desligada para este contato"}
                </p>
              </div>
            </header>
            <ol className="flex-1 space-y-2 overflow-y-auto bg-superficie-2/40 px-4 py-5 sm:px-6">
              {historico.map((m, i) => {
                const novoDia = i === 0 || dia(historico[i - 1].criadaEm) !== dia(m.criadaEm);
                const deles = m.origem === "paciente";
                return (
                  <li key={m.id}>
                    {novoDia && <p className="my-3 text-center text-xs font-semibold text-tinta-suave first-letter:uppercase">{dia(m.criadaEm)}</p>}
                    <div className={`flex ${deles ? "justify-start" : "justify-end"}`}>
                      <div
                        className={`max-w-[85%] rounded-3xl px-4 py-2.5 text-[15px] shadow-sm sm:max-w-[70%] ${
                          deles ? "rounded-bl-md bg-superficie" : m.origem === "ia" ? "rounded-br-md bg-acao text-acao-texto" : "rounded-br-md bg-acao/20"
                        }`}
                      >
                        {!deles && (
                          <p className={`mb-0.5 flex items-center gap-1 text-[11px] font-bold ${m.origem === "ia" ? "text-acao-texto/70" : "text-tinta"}`}>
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
                        <p className={`mt-0.5 text-right text-[11px] ${!deles && m.origem === "ia" ? "text-acao-texto/60" : "text-tinta-suave"}`}>{hora(m.criadaEm)}</p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </section>
    </div>
  );
}
