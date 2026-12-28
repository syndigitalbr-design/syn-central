import Link from "next/link";
import { ArrowLeft, Bot, PauseCircle, UserRound } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { db } from "@/db";
import { contarFiltros, lerFiltro, linhasDoBloco, type Filtro } from "@/lib/cliente/conversas-lista";
import { configuracaoCliente, DIAS_ANTIGA, fotosDosContatos, resumoConversas } from "@/lib/cliente/painel";
import { desdeConexao } from "@/lib/cliente/conexao";
import { estadoConversa, travadoSemWhatsapp } from "@/lib/cliente/recursos";
import { historicoPaginado, PAGINA_MENSAGENS, quantasVer } from "@/lib/conversas";
import { telefone } from "@/lib/formato";
import { exigirCliente } from "@/lib/cliente/sessao";
import { FotoContato, IconeWhatsapp, NomeContato } from "../ui";
import { WhatsappPrimeiro } from "../trava";
import { RolarParaFim } from "../vivo";
import { acaoDevolverIa, acaoIaDoContato, acaoPausarIa, acaoResolver } from "./acoes";
import { acaoLigarIa } from "../configuracoes/acoes";
import { ListaDoCliente } from "./lista";
import { TestarIa } from "./teste-ia";
import { Interruptor } from "../configuracoes/interruptor";

const FUSO = { timeZone: "America/Sao_Paulo" } as const;
const texto = (v: string | string[] | undefined) =>
  typeof v === "string" ? v : "";
const hora = (d: Date) =>
  d.toLocaleTimeString("pt-BR", {
    ...FUSO,
    hour: "2-digit",
    minute: "2-digit",
  });
const diaLongo = (d: Date) =>
  d.toLocaleDateString("pt-BR", {
    ...FUSO,
    weekday: "long",
    day: "2-digit",
    month: "long",
  });

// 04/12/2026: o selo segue quem respondeu por último
const NOME_SITUACAO: Record<string, string> = {
  em_atendimento: "Com a equipe",
  resolvida: "Resolvida",
  nova: "Com a IA",
  ia: "Com a IA",
};

// em grupo, cada pessoa com a sua cor no nome (como no WhatsApp), sempre a mesma para o mesmo número
const CORES_AUTOR = ["#53bdeb", "#f7a072", "#c39bff", "#5fd4b8", "#ff8fb8", "#a5d86b", "#f5c04f", "#7fb2ff"];
const corDoAutor = (chave: string) => CORES_AUTOR[[...chave].reduce((t, ch) => (t * 31 + ch.charCodeAt(0)) >>> 0, 7) % CORES_AUTOR.length];

/**
 * CONVERSAS (28/11/2026; enxugada em 29/11/2026: sem rolar a página e só com o que importa): juntou as antigas Atendimentos, Conversas e Clientes. Em cima, os números
 * (que também filtram a lista); embaixo, a lista à esquerda e a conversa aberta ao lado (`?c=`), com
 * cara de WhatsApp: fundo de desenhos, balões, quem está atendendo (IA ou equipe) e a ficha do contato.
 * No celular, a conversa ocupa a tela e tem "voltar".
 */
export default async function ConversasCliente({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const filtro = lerFiltro(sp.filtro);
  const banco = await db();
  const cfg = await configuracaoCliente(banco, c.clinicaId);
  const iaLigada = cfg?.modo === "ia";
  if (travadoSemWhatsapp(cfg, c.admin))
    return (
      <WhatsappPrimeiro oQue="as suas conversas" clinicaNome={c.clinicaNome} />
    );
  // 28/12/2026: o resumo de cada conversa (para os números e a ordem) e, da lista, só as 30 primeiras; as
  // outras a própria lista pede quando aparecem (./lista.tsx)
  const resumo = await resumoConversas(banco, c.clinicaId);
  const contagem = contarFiltros(resumo);
  // a conversa aberta: só se o contato for desta clínica (o resumo vem filtrado pela sessão)
  const idAberto = texto(sp.c);
  const aberta = resumo.find((x) => x.id === idAberto) ?? null;
  const [primeiras, fotos, desde] = await Promise.all([
    linhasDoBloco(banco, c.clinicaId, resumo, { filtro, bloco: 0 }),
    fotosDosContatos(banco, c.clinicaId, aberta ? [aberta.id] : []),
    desdeConexao(banco, c.clinicaId),
  ]);
  // conversas pesadas (03/12/2026): as 100 mais recentes; "Ver mensagens anteriores" traz mais
  const quantas = quantasVer(sp.ver);
  const [{ mensagens: historicoTodo, temMais: temMaisTodo }, estado] = aberta
    ? await Promise.all([
        historicoPaginado(
          banco,
          { tipo: "clinica", id: c.clinicaId },
          aberta.id,
          quantas,
        ),
        // grupo da SYN: só leitura (sem "vou atender eu", "resolver" nem IA do contato)
        aberta.grupoSyn ? { aberta: false, pausadaAte: null, iaDoContato: true, telefone: aberta.telefone } : estadoConversa(banco, c.clinicaId, aberta.id),
      ])
    : [{ mensagens: [], temMais: false }, null];
  // só o WhatsApp atual (04/12/2026): as mensagens de antes da conexão não aparecem
  const historico = desde && !aberta?.grupoSyn ? historicoTodo.filter((m) => m.criadaEm >= desde) : historicoTodo;
  const ehGrupoAberto = !!aberta?.telefone.endsWith("@g.us");
  const temMais = temMaisTodo && historico.length === historicoTodo.length;

  const link = (o: { filtro?: Filtro; c?: string | null }) => {
    const f = o.filtro ?? filtro;
    const q = new URLSearchParams(
      Object.entries({
        filtro: f === "todas" ? "" : f,
        c: o.c === undefined ? (aberta?.id ?? "") : (o.c ?? ""),
      }).filter(([, v]) => v),
    );
    return `/conversas${q.size ? `?${q}` : ""}`;
  };

  const filtros: [Filtro, string, number][] = [
    ["todas", "Todas", contagem.todas],
    ["nao_lidas", "Esperando resposta", contagem.nao_lidas],
    ["ia", "Com a IA", contagem.ia],
    ["equipe", "Com a equipe", contagem.equipe],
    ["resolvidas", "Resolvidas", contagem.resolvidas],
    // paradas há mais de 7 dias sem resolver (04/12/2026)
    ["antigas", "Antigas", contagem.antigas],
  ];
  const situacao =
    aberta && estado
      ? estado.pausadaAte
        ? "em_atendimento"
        : aberta.status
      : "ia";

  return (
    <div data-rolagem-normal className="mx-auto flex w-full max-w-[1280px] flex-col gap-3 lg:min-h-0 lg:flex-1">
      {/* título e filtros numa linha só: a conversa fica com o resto da tela, sem rolar a página */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 ${aberta ? "max-lg:hidden" : ""}`}
      >
        <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta">
          Conversas
        </h1>
        {/* 10/12/2026: o cliente testa a própria IA aqui mesmo (nada vai para o WhatsApp) */}
        <TestarIa />
        {/* 09/12/2026 (pedido do Matheus): ligar/desligar a IA bem à vista, aqui mesmo */}
        <div
          className={`flex items-center gap-3 rounded-xl border px-3 py-1.5 ${iaLigada ? "border-[#2f7d57]/40 bg-[#2f7d57]/10" : "border-[#b4403a]/40 bg-[#b4403a]/10"}`}
        >
          <Bot className={`size-5 ${iaLigada ? "text-[#2f7d57]" : "text-vermelho-suave"}`} />
          <span className="text-[13px] font-semibold text-tinta">
            <span className={iaLigada ? "text-[#2f7d57]" : "text-[#b4403a]"}>{iaLigada ? "IA atendendo todo mundo" : "IA desligada"}</span>
          </span>
          <Interruptor ligado={iaLigada} mudar={acaoLigarIa} rotulo="Ligar ou desligar a IA" />
        </div>
        <nav
          aria-label="Filtrar"
          className="flex flex-wrap gap-1 rounded-lg border border-linha bg-superficie p-1"
        >
          {filtros.map(([f, nome, n]) => (
            <Link
              key={f}
              href={link({ filtro: f })}
              scroll={false}
              prefetch={false}
              aria-current={filtro === f ? "true" : undefined}
              className={`rounded-md px-3 py-1.5 text-[13px] transition ${filtro === f ? "bg-marca font-medium text-white" : "text-tinta-media hover:bg-realce hover:text-tinta"}`}
            >
              {nome}{" "}
              <span
                className={`tabular-nums ${filtro === f ? "text-white/75" : "text-tinta-suave"}`}
              >
                {n}
              </span>
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[340px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        {/* lista */}
        <section
          // no celular também tem altura fixa: é a lista que rola, e só o que está à vista fica carregado
          className={`cartao flex min-h-0 flex-col overflow-hidden max-lg:h-[calc(100dvh-7.5rem)] ${aberta ? "max-lg:hidden" : ""}`}
        >
          <ListaDoCliente
            key={filtro}
            filtro={filtro}
            primeiras={primeiras.linhas}
            total={primeiras.total}
            aberta={aberta?.id}
            vazio={filtro === "antigas" ? `Nenhuma conversa parada há mais de ${DIAS_ANTIGA} dias.` : "Nenhuma conversa aqui."}
          />
        </section>

        {/* conversa aberta, com cara de WhatsApp */}
        <section
          className={`wa-painel flex min-h-0 flex-col overflow-hidden rounded-xl border border-linha max-lg:h-[calc(100dvh-7.5rem)] ${aberta ? "" : "max-lg:hidden"}`}
        >
          {!aberta || !estado ? (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div className="max-w-sm rounded-2xl bg-[var(--wa-topo)] px-6 py-8 text-[var(--wa-texto)] shadow-lg">
                <IconeWhatsapp className="mx-auto size-14" />
                <p className="mt-4 text-lg font-semibold">
                  Escolha uma conversa
                </p>
              </div>
            </div>
          ) : (
            <>
              <header className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-[var(--wa-topo)] px-3 py-2.5 text-[var(--wa-texto)] sm:px-4">
                <Link
                  href={link({ c: null })}
                  aria-label="Voltar para a lista"
                  className="rounded-full p-1.5 hover:bg-black/10 lg:hidden"
                >
                  <ArrowLeft className="size-5" />
                </Link>
                <FotoContato foto={fotos.get(aberta.id) ?? null} className="size-10" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    <NomeContato nome={aberta.grupoSyn ?? aberta.nome} telefone={aberta.telefone} semRotulo />
                  </p>
                  <p className="truncate text-xs text-[var(--wa-suave)]">
                    <span className="font-medium text-[var(--wa-texto)]">
                      {NOME_SITUACAO[situacao] ?? ""}
                    </span>
                    <span className="max-sm:hidden">
                      {" "}
                      {aberta.grupoSyn
                        ? "Grupo com a SYN"
                        : aberta.telefone.endsWith("@g.us")
                          ? "Grupo"
                          : telefone(aberta.telefone)}
                    </span>
                  </p>
                </div>
                {(estado.aberta || !aberta.telefone.endsWith("@g.us")) && (
                  <span className="syn-acoes flex shrink-0 flex-wrap items-center justify-end gap-1.5 max-sm:basis-full max-sm:justify-start">
                    {!estado.aberta ? null : estado.pausadaAte ? (
                      <Formulario
                        acao={acaoDevolverIa.bind(null, aberta.id)}
                        textoBotao="Devolver para a IA"
                        textoEnviando="Devolvendo…"
                        variante="secundario"
                        className="flex flex-col gap-1"
                      />
                    ) : (
                      <Formulario
                        acao={acaoPausarIa.bind(null, aberta.id)}
                        textoBotao="Vou atender"
                        textoEnviando="Pausando…"
                        variante="secundario"
                        className="flex flex-col gap-1"
                      />
                    )}
                    {!aberta.telefone.endsWith("@g.us") && (
                      <span className="flex items-center gap-2 rounded-full bg-black/5 px-2.5 py-1 text-[12px] font-semibold">
                        IA neste contato
                        <Interruptor
                          ligado={estado.iaDoContato}
                          mudar={acaoIaDoContato.bind(null, aberta.id)}
                          rotulo="IA neste contato"
                        />
                      </span>
                    )}
                    {estado.aberta && (
                      <Formulario
                        acao={acaoResolver.bind(null, aberta.id)}
                        textoBotao="Resolver"
                        textoEnviando="Salvando…"
                        variante="discreto"
                        className="flex flex-col gap-1"
                        confirmar="Marcar esta conversa como resolvida? Se a pessoa escrever de novo, abre uma conversa nova."
                      />
                    )}
                  </span>
                )}
              </header>

              {/* mais informações da conversa (03/12/2026), numa faixa só para não roubar espaço */}
              {historico.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-black/5 bg-[var(--wa-topo)] px-4 pb-2 text-[12px] text-[var(--wa-suave)]">
                  <span>
                    <b className="text-[var(--wa-texto)]">{historico.length}</b>{" "}
                    mensagens
                  </span>
                  <span>
                    🙋{" "}
                    <b className="text-[var(--wa-texto)]">
                      {historico.filter((m) => m.origem === "paciente").length}
                    </b>{" "}
                    do contato
                  </span>
                  <span>
                    🤖{" "}
                    <b className="text-[var(--wa-texto)]">
                      {historico.filter((m) => m.origem === "ia").length}
                    </b>{" "}
                    da IA
                  </span>
                  <span>
                    👤{" "}
                    <b className="text-[var(--wa-texto)]">
                      {historico.filter((m) => m.origem === "humano").length}
                    </b>{" "}
                    da equipe
                  </span>
                  <span>
                    primeira mensagem em{" "}
                    <b className="text-[var(--wa-texto)]">
                      {historico[0].criadaEm.toLocaleDateString("pt-BR", {
                        timeZone: "America/Sao_Paulo",
                        day: "2-digit",
                        month: "2-digit",
                        year: "2-digit",
                      })}
                    </b>
                  </span>
                  <Link
                    href={`/crm?busca=${encodeURIComponent(aberta.telefone.replace(/\D/g, "").slice(-8))}`}
                    className="font-semibold text-azul hover:underline"
                  >
                    Ver no CRM →
                  </Link>
                </p>
              )}

              {!estado.iaDoContato && (
                <p className="flex items-center gap-2 bg-[#b4403a] px-4 py-2 text-[13px] font-medium text-white">
                  <Bot className="size-4 shrink-0" /> A IA está desligada para este contato: ela não responde
                  nada para ele até você ligar de novo.
                </p>
              )}
              {estado.pausadaAte && (
                <p className="flex items-center gap-2 bg-[#a9701f] px-4 py-2 text-[13px] font-medium text-[#1f1400]">
                  <PauseCircle className="size-4 shrink-0" /> Sua equipe está
                  atendendo. A IA volta às {hora(estado.pausadaAte)}.
                </p>
              )}

              <ol
                id="lista-mensagens"
                className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-[6%]"
              >
                {historico.length === 0 && (
                  <li className="py-10 text-center text-sm text-[var(--wa-suave)]">
                    Nenhuma mensagem ainda.
                  </li>
                )}
                {temMais && (
                  <li className="mb-3 text-center">
                    <Link
                      href={`${link({})}&ver=${quantas + PAGINA_MENSAGENS}`}
                      scroll={false}
                      className="inline-flex rounded-full bg-[var(--wa-balao-ela,#ffffff1a)] px-3 py-1 text-xs font-semibold text-[var(--wa-suave)] shadow-sm hover:text-[var(--wa-texto)]"
                    >
                      Ver mensagens anteriores
                    </Link>
                  </li>
                )}
                {historico.map((m, i) => {
                  const novoDia =
                    i === 0 ||
                    diaLongo(historico[i - 1].criadaEm) !==
                      diaLongo(m.criadaEm);
                  const deles = m.origem === "paciente";
                  // mensagens seguidas do mesmo lado ficam juntinhas, sem "rabinho" (igual ao WhatsApp)
                  // em grupo, "seguida" é a mesma pessoa de novo (não só o mesmo lado)
                  const seguida =
                    i > 0 &&
                    !novoDia &&
                    historico[i - 1].origem === m.origem &&
                    (!ehGrupoAberto || historico[i - 1].autorNumero === m.autorNumero);
                  // grupo (10/12/2026): quem escreveu aparece em cima do balão, com a sua cor
                  const autorGrupo =
                    ehGrupoAberto && deles
                      ? m.autorNome?.trim() || (m.autorNumero ? telefone(m.autorNumero) : "Participante")
                      : null;
                  return (
                    <li key={m.id} className={seguida ? "mt-0.5" : "mt-2"}>
                      {novoDia && (
                        <p className="my-3 text-center">
                          <span className="rounded-lg bg-[var(--wa-data)] px-3 py-1.5 text-[11.5px] text-[var(--wa-suave)] shadow-sm first-letter:uppercase">
                            {diaLongo(m.criadaEm)}
                          </span>
                        </p>
                      )}
                      <div
                        className={`flex ${deles ? "justify-start" : "justify-end"}`}
                      >
                        <div
                          data-lado={deles ? "ela" : "eu"}
                          className={`wa-balao min-w-0 max-w-[85%] rounded-lg px-2.5 pt-1.5 pb-1 text-[14.2px] leading-snug sm:max-w-[65%] ${seguida ? "!rounded-lg before:hidden" : ""}`}
                        >
                          {autorGrupo && !seguida && (
                            <p className="mb-0.5 text-[12px] font-semibold" style={{ color: corDoAutor(m.autorNumero || autorGrupo) }}>
                              {autorGrupo}
                              {m.autorNome?.trim() && m.autorNumero && (
                                <span className="ml-1.5 font-normal text-[var(--wa-suave)]">{telefone(m.autorNumero)}</span>
                              )}
                            </p>
                          )}
                          {!deles && !seguida && (
                            <p
                              className={`mb-0.5 flex items-center gap-1 text-[12px] font-semibold ${m.origem === "ia" ? "text-[var(--wa-ia)]" : "text-[var(--wa-equipe)]"}`}
                            >
                              {m.origem === "ia" ? (
                                <>
                                  <Bot className="size-3.5" /> IA
                                </>
                              ) : (
                                <>
                                  <UserRound className="size-3.5" />{" "}
                                  {aberta.grupoSyn ? "SYN" : m.autorNome || "Sua equipe"}
                                </>
                              )}
                            </p>
                          )}
                          {/* wrap-anywhere: link ou palavra enorme quebra dentro do balão no celular */}
                          <p className="flow-root whitespace-pre-wrap wrap-anywhere">
                            {m.texto}
                            <span className="float-right mt-1.5 ml-3 text-[10.5px] text-[var(--wa-suave)]">
                              {hora(m.criadaEm)}
                            </span>
                          </p>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
              <RolarParaFim
                alvo="lista-mensagens"
                chave={`${aberta.id}:${historico.at(-1)?.id ?? ""}`}
              />

              <footer className="flex justify-center bg-[var(--wa-topo)] px-4 py-2.5">
                {aberta.telefone.endsWith("@g.us") ? null : (
                  <a
                    href={`https://wa.me/${aberta.telefone.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-linha-forte bg-superficie px-4 py-2 text-[13px] font-medium text-tinta transition hover:bg-realce"
                  >
                    <IconeWhatsapp className="size-5" /> Responder no WhatsApp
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
