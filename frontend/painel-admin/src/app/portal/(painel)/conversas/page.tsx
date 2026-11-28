import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, BellDot, Bot, CircleCheck, MessagesSquare, PauseCircle, Search, UserRound } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { db } from "@/db";
import { configuracaoCliente, conversasPainel, fichaContato } from "@/lib/cliente/painel";
import { estadoConversa, travadoSemWhatsapp } from "@/lib/cliente/recursos";
import { historicoDoContato } from "@/lib/conversas";
import { telefone } from "@/lib/formato";
import { exigirCliente } from "@/lib/cliente/sessao";
import { CabecalhoTela, FotoContato, IconeWhatsapp } from "../ui";
import { WhatsappPrimeiro } from "../trava";
import { RolarParaFim } from "../vivo";
import { acaoDevolverIa, acaoPausarIa, acaoResolver } from "./acoes";

type Filtro = "todas" | "nao_lidas" | "ia" | "equipe" | "resolvidas";
const FILTROS: Filtro[] = ["todas", "nao_lidas", "ia", "equipe", "resolvidas"];
const FUSO = { timeZone: "America/Sao_Paulo" } as const;
const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { ...FUSO, hour: "2-digit", minute: "2-digit" });
const diaCurto = (d: Date) => d.toLocaleDateString("pt-BR", { ...FUSO, day: "2-digit", month: "2-digit", year: "numeric" });
const diaLongo = (d: Date) => d.toLocaleDateString("pt-BR", { ...FUSO, weekday: "long", day: "2-digit", month: "long" });
const quando = (d: Date) => (diaCurto(d) === diaCurto(new Date()) ? hora(d) : diaCurto(d).slice(0, 5));

/**
 * CONVERSAS (28/11/2026): juntou as antigas Atendimentos, Conversas e Clientes. Em cima, os números
 * (que também filtram a lista); embaixo, a lista à esquerda e a conversa aberta ao lado (`?c=`), com
 * cara de WhatsApp: fundo de desenhos, balões, quem está atendendo (IA ou equipe) e a ficha do contato.
 * No celular, a conversa ocupa a tela e tem "voltar".
 */
export default async function ConversasCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const filtro: Filtro = FILTROS.includes(sp.filtro as Filtro) ? (sp.filtro as Filtro) : "todas";
  const busca = texto(sp.busca);
  const banco = await db();
  if (travadoSemWhatsapp(await configuracaoCliente(banco, c.clinicaId), c.admin)) return <WhatsappPrimeiro oQue="as suas conversas" clinicaNome={c.clinicaNome} />;
  const { lista: todas } = await conversasPainel(banco, c.clinicaId, "todas", busca);

  const daIa = (s: string) => s === "ia" || s === "nova";
  const contagem: Record<Filtro, number> = {
    todas: todas.length,
    nao_lidas: todas.filter((x) => x.naoLidas > 0).length,
    ia: todas.filter((x) => daIa(x.status)).length,
    equipe: todas.filter((x) => x.status === "em_atendimento").length,
    resolvidas: todas.filter((x) => x.status === "resolvida").length,
  };
  const lista = todas.filter((x) =>
    filtro === "nao_lidas" ? x.naoLidas > 0 : filtro === "ia" ? daIa(x.status) : filtro === "equipe" ? x.status === "em_atendimento" : filtro === "resolvidas" ? x.status === "resolvida" : true,
  );

  // a conversa aberta: só se o contato for desta clínica (a lista vem filtrada pela sessão)
  const idAberto = texto(sp.c);
  const aberta = /^[0-9a-f-]{36}$/i.test(idAberto) ? ((await conversasPainel(banco, c.clinicaId, "todas")).lista.find((x) => x.id === idAberto) ?? null) : null;
  const [historico, estado, ficha] = aberta
    ? await Promise.all([
        historicoDoContato(banco, { tipo: "clinica", id: c.clinicaId }, aberta.id),
        estadoConversa(banco, c.clinicaId, aberta.id),
        fichaContato(banco, c.clinicaId, aberta.id),
      ])
    : [[], null, null];

  const link = (o: { filtro?: Filtro; c?: string | null }) => {
    const f = o.filtro ?? filtro;
    const q = new URLSearchParams(Object.entries({ filtro: f === "todas" ? "" : f, busca, c: o.c === undefined ? (aberta?.id ?? "") : (o.c ?? "") }).filter(([, v]) => v));
    return `/conversas${q.size ? `?${q}` : ""}`;
  };

  const numeros: [Filtro, string, number, typeof Bot, string][] = [
    ["todas", "Conversas", contagem.todas, MessagesSquare, "text-azul bg-[#2563eb]/12"],
    ["ia", "Com a IA agora", contagem.ia, Bot, "text-roxo-suave bg-[#8b5cf6]/12"],
    ["equipe", "Com a sua equipe", contagem.equipe, UserRound, "text-laranja-suave bg-[#f97316]/12"],
    ["nao_lidas", "Esperando resposta", contagem.nao_lidas, BellDot, "text-vermelho-suave bg-[#ef4444]/12"],
    ["resolvidas", "Resolvidas", contagem.resolvidas, CircleCheck, "text-verde-suave bg-[#22c55e]/12"],
  ];
  const situacao = aberta && estado ? (estado.pausadaAte ? "em_atendimento" : aberta.status) : "ia";

  return (
    <div>
      <div className={aberta ? "max-lg:hidden" : ""}>
        <CabecalhoTela titulo="Conversas" subtitulo="Tudo o que a IA e a sua equipe conversaram com os seus clientes, como no WhatsApp." />
        {/* os números também são os filtros */}
        <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
          {numeros.map(([f, nome, n, Icone, cor]) => (
            <Link
              key={f}
              href={link({ filtro: f })}
              aria-current={filtro === f ? "true" : undefined}
              className={`flex items-center gap-3 rounded-2xl border bg-superficie px-3.5 py-3 transition hover:-translate-y-0.5 ${
                filtro === f ? "border-[#3b82f6] shadow-[0_8px_24px_-14px_rgb(37_99_235/0.8)]" : "border-linha hover:border-linha-forte"
              }`}
            >
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${cor}`}>
                <Icone className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xl leading-tight font-bold text-tinta">{n}</span>
                <span className="block truncate text-[12px] text-tinta-suave">{nome}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:h-[calc(100dvh-17rem)] lg:min-h-[32rem] lg:grid-cols-[minmax(300px,380px)_1fr]">
        {/* lista */}
        <section className={`cartao flex min-h-0 flex-col overflow-hidden ${aberta ? "max-lg:hidden" : ""}`}>
          <form method="get" className="border-b border-linha p-3">
            {filtro !== "todas" && <input type="hidden" name="filtro" value={filtro} />}
            <label className="flex items-center gap-2 rounded-full border border-linha bg-superficie-2 px-3.5 py-2 text-sm text-tinta-suave">
              <Search className="size-4 shrink-0" />
              <input name="busca" defaultValue={busca} placeholder="Buscar por nome ou número" className="min-w-0 flex-1 bg-transparent text-tinta outline-none placeholder:text-tinta-suave" />
            </label>
          </form>
          {lista.length === 0 ? (
            <p className="p-6 text-center text-sm text-tinta-suave">{busca ? "Ninguém com esse nome ou número." : "Nenhuma conversa aqui."}</p>
          ) : (
            <ul className="min-h-0 flex-1 divide-y divide-linha overflow-y-auto">
              {lista.map((x) => {
                const atual = aberta?.id === x.id;
                return (
                  <li key={x.id}>
                    <Link
                      href={link({ c: x.id })}
                      aria-current={atual ? "true" : undefined}
                      className={`flex items-center gap-3 px-3.5 py-3 transition ${atual ? "bg-[#2563eb]/10" : "hover:bg-realce"}`}
                    >
                      <FotoContato foto={x.foto} className="size-11" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-tinta">{x.nome || telefone(x.telefone)}</span>
                          <span className={`shrink-0 text-[11px] ${x.naoLidas ? "font-semibold text-[#16a34a]" : "text-tinta-suave"}`}>{quando(x.ultimaEm)}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-2">
                          <span className="flex min-w-0 flex-1 items-center gap-1 text-[12.5px] text-tinta-suave">
                            {x.ultimaOrigem === "ia" && <Bot aria-label="IA:" className="size-3.5 shrink-0 text-azul" />}
                            {x.ultimaOrigem === "humano" && <UserRound aria-label="Equipe:" className="size-3.5 shrink-0 text-laranja-suave" />}
                            <span className="truncate">{x.ultimoTexto}</span>
                          </span>
                          {x.naoLidas > 0 && (
                            <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[#25d366] px-1.5 text-[11px] font-bold text-[#0b141a]">
                              {x.naoLidas > 99 ? "99+" : x.naoLidas}
                            </span>
                          )}
                        </span>
                        <span className="mt-1 block">
                          <QuemAtende status={x.status} pequeno />
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* conversa aberta, com cara de WhatsApp */}
        <section className={`wa-painel flex min-h-0 flex-col overflow-hidden rounded-[18px] border border-linha max-lg:h-[calc(100dvh-6.5rem)] ${aberta ? "" : "max-lg:hidden"}`}>
          {!aberta || !estado ? (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div className="max-w-sm rounded-2xl bg-[var(--wa-topo)] px-6 py-8 text-[var(--wa-texto)] shadow-lg">
                <IconeWhatsapp className="mx-auto size-14" />
                <p className="mt-4 text-lg font-semibold">Escolha uma conversa</p>
                <p className="mt-1 text-sm text-[var(--wa-suave)]">Clique em alguém na lista para ver a conversa aqui, com tudo o que a IA e a sua equipe responderam.</p>
              </div>
            </div>
          ) : (
            <>
              <header className="flex items-center gap-3 bg-[var(--wa-topo)] px-3 py-2.5 text-[var(--wa-texto)] sm:px-4">
                <Link href={link({ c: null })} aria-label="Voltar para a lista" className="rounded-full p-1.5 hover:bg-black/10 lg:hidden">
                  <ArrowLeft className="size-5" />
                </Link>
                <FotoContato foto={aberta.foto} className="size-10" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{aberta.nome || telefone(aberta.telefone)}</p>
                  <p className="truncate text-xs text-[var(--wa-suave)]">{aberta.telefone.endsWith("@g.us") ? "Grupo" : telefone(aberta.telefone)}</p>
                </div>
                <span className="max-sm:hidden">
                  <QuemAtende status={situacao} />
                </span>
              </header>

              {/* ficha do contato (a antiga tela Clientes) e o que dá para fazer */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-black/10 bg-[var(--wa-topo)] px-4 py-2.5 text-[12px] text-[var(--wa-suave)]">
                <span className="sm:hidden">
                  <QuemAtende status={situacao} pequeno />
                </span>
                {ficha && (
                  <>
                    <Dado>Cliente desde {diaCurto(ficha.desde)}</Dado>
                    <Dado>
                      {ficha.atendimentos} {ficha.atendimentos === 1 ? "atendimento" : "atendimentos"}
                    </Dado>
                    <Dado>
                      <Bot className="size-3.5 text-[var(--wa-ia)]" /> {ficha.daIa} da IA
                    </Dado>
                    <Dado>
                      <UserRound className="size-3.5 text-[var(--wa-equipe)]" /> {ficha.daEquipe} da equipe
                    </Dado>
                  </>
                )}
                <span className="ml-auto flex flex-wrap items-start gap-2">
                  {estado.aberta &&
                    (estado.pausadaAte ? (
                      <Formulario acao={acaoDevolverIa.bind(null, aberta.id)} textoBotao="Devolver para a IA" textoEnviando="Devolvendo…" variante="secundario" className="flex flex-col gap-1" />
                    ) : (
                      <Formulario acao={acaoPausarIa.bind(null, aberta.id)} textoBotao="Vou atender eu" textoEnviando="Pausando…" variante="secundario" className="flex flex-col gap-1" />
                    ))}
                  {estado.aberta && (
                    <Formulario
                      acao={acaoResolver.bind(null, aberta.id)}
                      textoBotao="Marcar como resolvida"
                      textoEnviando="Salvando…"
                      variante="discreto"
                      className="flex flex-col gap-1"
                      confirmar="Marcar esta conversa como resolvida? Se a pessoa escrever de novo, abre uma conversa nova."
                    />
                  )}
                </span>
              </div>
              {estado.pausadaAte && (
                <p className="flex items-center gap-2 bg-[#f59e0b] px-4 py-2 text-[13px] font-medium text-[#1f1400]">
                  <PauseCircle className="size-4 shrink-0" /> A IA está pausada nesta conversa até {hora(estado.pausadaAte)}. Quem responde é a sua equipe.
                </p>
              )}

              <ol id="lista-mensagens" className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-[6%]">
                {historico.length === 0 && <li className="py-10 text-center text-sm text-[var(--wa-suave)]">Nenhuma mensagem ainda.</li>}
                {historico.map((m, i) => {
                  const novoDia = i === 0 || diaLongo(historico[i - 1].criadaEm) !== diaLongo(m.criadaEm);
                  const deles = m.origem === "paciente";
                  // mensagens seguidas do mesmo lado ficam juntinhas, sem "rabinho" (igual ao WhatsApp)
                  const seguida = i > 0 && !novoDia && historico[i - 1].origem === m.origem;
                  return (
                    <li key={m.id} className={seguida ? "mt-0.5" : "mt-2"}>
                      {novoDia && (
                        <p className="my-3 text-center">
                          <span className="rounded-lg bg-[var(--wa-data)] px-3 py-1.5 text-[11.5px] text-[var(--wa-suave)] shadow-sm first-letter:uppercase">{diaLongo(m.criadaEm)}</span>
                        </p>
                      )}
                      <div className={`flex ${deles ? "justify-start" : "justify-end"}`}>
                        <div
                          data-lado={deles ? "ela" : "eu"}
                          className={`wa-balao min-w-0 max-w-[85%] rounded-lg px-2.5 pt-1.5 pb-1 text-[14.2px] leading-snug sm:max-w-[65%] ${seguida ? "!rounded-lg before:hidden" : ""}`}
                        >
                          {!deles && !seguida && (
                            <p className={`mb-0.5 flex items-center gap-1 text-[12px] font-semibold ${m.origem === "ia" ? "text-[var(--wa-ia)]" : "text-[var(--wa-equipe)]"}`}>
                              {m.origem === "ia" ? (
                                <>
                                  <Bot className="size-3.5" /> IA
                                </>
                              ) : (
                                <>
                                  <UserRound className="size-3.5" /> {m.autorNome || "Sua equipe"}
                                </>
                              )}
                            </p>
                          )}
                          {/* wrap-anywhere: link ou palavra enorme quebra dentro do balão no celular */}
                          <p className="whitespace-pre-wrap wrap-anywhere">
                            {m.texto}
                            <span className="float-right mt-1.5 ml-3 text-[10.5px] text-[var(--wa-suave)]">{hora(m.criadaEm)}</span>
                          </p>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
              <RolarParaFim alvo="lista-mensagens" />

              <footer className="flex flex-wrap items-center gap-3 bg-[var(--wa-topo)] px-4 py-3 text-[var(--wa-texto)]">
                <p className="min-w-0 flex-1 basis-48 text-[13px] text-[var(--wa-suave)]">Para escrever para esta pessoa, use o WhatsApp da empresa. A conversa aparece aqui sozinha.</p>
                {!aberta.telefone.endsWith("@g.us") && (
                  <a
                    href={`https://wa.me/${aberta.telefone.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-full bg-[#25d366] px-4 py-2 text-[13px] font-semibold text-[#0b141a] transition hover:brightness-105"
                  >
                    Responder no WhatsApp
                  </a>
                )}
              </footer>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function Dado({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-1 whitespace-nowrap">{children}</span>;
}

/** Quem está cuidando da conversa, bem visível: IA, equipe, contato novo ou resolvida. */
function QuemAtende({ status, pequeno = false }: { status: string; pequeno?: boolean }) {
  const [nome, Icone, cor]: [string, typeof Bot, string] =
    status === "em_atendimento"
      ? ["Sua equipe está atendendo", UserRound, "bg-[#f97316]/15 text-laranja-suave border-[#f97316]/40"]
      : status === "resolvida"
        ? ["Resolvida", CircleCheck, "bg-[#22c55e]/15 text-verde-suave border-[#22c55e]/40"]
        : status === "nova"
          ? ["Contato novo · com a IA", Bot, "bg-[#8b5cf6]/15 text-roxo-suave border-[#8b5cf6]/40"]
          : ["A IA está atendendo", Bot, "bg-[#2563eb]/12 text-azul border-[#3b82f6]/40"];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap ${pequeno ? "px-2 py-0.5 text-[10.5px]" : "px-3 py-1 text-xs"} ${cor}`}>
      <Icone className={pequeno ? "size-3" : "size-3.5"} /> {nome}
    </span>
  );
}
