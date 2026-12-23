import Link from "next/link";
import { temGrupoDeAlertas } from "@/lib/grupos-cliente";
import type { ReactNode } from "react";
import { ExportarConversas } from "./exportar";
import type { ContatoDaLista } from "@/lib/conversas";
import { and, eq } from "drizzle-orm";
import { ArrowLeft, BellOff, Headset, UserRound, Users } from "lucide-react";
import {
  acaoApagarConversa,
  acaoIaContato,
  acaoIaGeral,
  acaoVoltarIa,
} from "@/app/(painel)/_conversas/acoes";
import { Formulario } from "../formulario";
import { db } from "@/db";
import { clinicaIa, conversas } from "@/db/schema";
import {
  gastoIaConversas,
  historicoPaginado,
  iaGeral,
  PAGINA_CONTATOS,
  PAGINA_MENSAGENS,
  comQuantos,
  contarContatos,
  listarContatos,
  porQueSemResposta,
  type Dono,
  type MensagemDoHistorico,
} from "@/lib/conversas";
import { tokens as fmtTokens, usd } from "@/lib/gasto-ia";
import { haQuanto, hora, telefone } from "@/lib/formato";
import { sinalModo } from "@/lib/rotulos";
import { AtualizarSozinho } from "../atualizar-sozinho";
import { Sinal } from "../ui";
import { ehGrupo, nomeDoContato, numeroVisivel } from "@/lib/nome-contato";
import { BotaoIa } from "./botao-ia";
import { CarregarAoRolar } from "./carregar-ao-rolar";
import { TextoWhatsapp } from "./texto-whatsapp";

/** Quanto tempo entre uma olhada e outra no banco (o n8n grava direto lá). */
const ATUALIZA_A_CADA_S = 5;
/** Mensagem do cliente sem resposta depois desse tempo ganha a marca "sem resposta". */
const SEM_RESPOSTA_APOS_MS = 2 * 60_000;

// em grupo, cada pessoa com a sua cor no nome (como no WhatsApp), sempre a mesma para o mesmo número
const CORES_AUTOR = ["#2563eb", "#c2410c", "#7c3aed", "#0f766e", "#be185d", "#4d7c0f", "#b45309", "#0369a1"];
const corDoAutor = (chave: string) => CORES_AUTOR[[...chave].reduce((t, ch) => (t * 31 + ch.charCodeAt(0)) >>> 0, 7) % CORES_AUTOR.length];

// cores leves (item D): balões claros, sem contorno grosso nem sombra
const QUEM = {
  paciente: { nome: "Contato", lado: "esquerda", cor: "bg-superficie" },
  ia: { nome: "IA", lado: "direita", cor: "bg-acao/15" },
  humano: { nome: "Humano", lado: "direita", cor: "bg-secundaria/15" },
} as const;

/** No Controle quem escreve não é cliente: é participante do grupo (ex.: os sócios). */
const nomeDeQuem = (origem: keyof typeof QUEM, dono: Dono) =>
  origem === "paciente" && dono.tipo === "recurso"
    ? "Participante"
    : QUEM[origem].nome;

const FUSO = "America/Sao_Paulo";
const diaDe = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: FUSO });
function rotuloDia(d: Date, agora: Date) {
  const dia = diaDe(d);
  if (dia === diaDe(agora)) return "Hoje";
  if (dia === diaDe(new Date(agora.getTime() - 86_400_000))) return "Ontem";
  return d.toLocaleDateString("pt-BR", {
    timeZone: FUSO,
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/**
 * Conversas de uma clínica ou de um recurso do Controle: lista de contatos + histórico, só
 * leitura. Atualiza sozinha. Clínica: mostra o modo de resposta (troca na aba IA). Controle:
 * botão IA geral. Os dois: IA por contato. Tudo fica na Auditoria.
 */
export async function PainelConversas({
  dono,
  nomeDono,
  selecionado,
  hrefContato: hrefContatoBase,
  hrefLista: hrefListaBase,
  avisoLigarGeral,
  alturaFixa = false,
  topo,
  ver,
  qt = PAGINA_CONTATOS,
  so,
  vazio,
  controle,
}: {
  dono: Dono;
  nomeDono: string;
  selecionado?: string;
  /** Link de um contato (ex.: `?c=<id>`). */
  hrefContato: (id: string) => string;
  /** Link da lista sem contato aberto (botão "voltar" no celular). */
  hrefLista: string;
  avisoLigarGeral: string;
  /** Computador: ocupa a altura do pai e só a lista e o chat rolam (tipo WhatsApp Web). */
  alturaFixa?: boolean;
  /** Algo para a mesma linha do botão da IA (ex.: a escolha do recurso no Controle). */
  topo?: ReactNode;
  /** Quantas mensagens mostrar (`?ver=`); começa com as 100 mais recentes. */
  ver?: number;
  /** Quantas conversas a lista mostra (`?qt=`); começa com 30 e cresce ao rolar. */
  qt?: number;
  /** Cliente: a lista dos contatos ou a dos grupos da SYN (10/12/2026). */
  so?: "contatos" | "grupos";
  /** O que mostrar quando a lista está vazia (no lugar do texto padrão). */
  vazio?: ReactNode;
  /** Grupos (10/12/2026): o controle da IA daquele grupo, logo abaixo do topo da conversa aberta. */
  controle?: (c: ContatoDaLista) => ReactNode;
}) {
  const banco = await db();
  const hrefContato = (id: string) => comQuantos(hrefContatoBase(id), qt);
  const hrefLista = comQuantos(hrefListaBase, qt);
  const [lista, totalContatos, geral, modo] = await Promise.all([
    listarContatos(banco, dono, qt, { so }),
    contarContatos(banco, dono, so),
    iaGeral(banco, dono),
    dono.tipo === "clinica"
      ? banco
          .select({ modo: clinicaIa.modoResposta })
          .from(clinicaIa)
          .where(eq(clinicaIa.clinicaId, dono.id))
          .then((r) => r[0]?.modo ?? "desligado")
      : Promise.resolve(null),
  ]);
  const respondendo = modo ? modo !== "desligado" : geral;
  // a conversa aberta pode não estar entre as carregadas (link direto, ou caiu na lista): busca só ela
  const atual = selecionado
    ? (lista.find((c) => c.id === selecionado) ??
      (/^[0-9a-f-]{36}$/i.test(selecionado) ? (await listarContatos(banco, dono, 1, { so, id: selecionado }))[0] : undefined))
    : undefined;
  const quantas = ver ?? PAGINA_MENSAGENS;
  // 21/12/2026: as buscas da conversa aberta saem juntas (antes, uma esperava a outra)
  const [{ mensagens: historico, temMais }, [gastoCliente, gastoConversa], temAlertas, [aberta]] = await Promise.all([
    atual ? historicoPaginado(banco, dono, atual.id, quantas) : Promise.resolve({ mensagens: [] as Awaited<ReturnType<typeof historicoPaginado>>["mensagens"], temMais: false }),
    // tokens da IA: do cliente inteiro (topo da aba) e da conversa aberta (topo do chat)
    dono.tipo === "clinica" ? Promise.all([gastoIaConversas(banco, dono.id), atual ? gastoIaConversas(banco, dono.id, atual.id) : null]) : Promise.all([null, atual ? gastoIaConversas(banco, null, atual.id) : null]),
    // grupo de alertas: sem ele, o aviso de "humano assumiu" manda criar (09/12/2026)
    dono.tipo === "clinica" ? temGrupoDeAlertas(banco, dono.id).catch(() => true) : Promise.resolve(true),
    // humano assumiu: a IA está parada nesta conversa até esta hora
    atual
      ? banco
          .select({ id: conversas.id, ate: conversas.iaPausadaAte, codigo: conversas.iaPausaCodigo })
          .from(conversas)
          .where(and(eq(conversas.contatoId, atual.id), eq(conversas.status, "aberta")))
      : Promise.resolve([]),
  ]);
  const agora = new Date();

  // altura fixa: a coluna ocupa o pai (lg:h-full) e cada lado rola sozinho; no celular continua como antes
  const coluna = alturaFixa
    ? "max-h-[72dvh] lg:h-full lg:max-h-none"
    : "max-h-[72dvh]";

  return (
    <div
      className={
        alturaFixa
          ? "space-y-3 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:gap-3 lg:space-y-0"
          : "space-y-3"
      }
    >
      <AtualizarSozinho segundos={ATUALIZA_A_CADA_S} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        {topo ?? null}
        {/* 10/12/2026: baixar/copiar a transcrição dos contatos escolhidos (análise e prompts) */}
        {lista.length > 0 && (
          <ExportarConversas
            dono={dono}
            so={so}
          />
        )}
        <p className={`text-sm text-tinta-suave ${topo ? "lg:ml-auto" : ""}`}>
          Só leitura · atualiza sozinho a cada {ATUALIZA_A_CADA_S} s ·{" "}
          {lista.length < totalContatos ? `${lista.length} de ` : ""}
          {totalContatos} {so === "grupos" ? (totalContatos === 1 ? "grupo" : "grupos") : totalContatos === 1 ? "contato" : "contatos"}
          {gastoCliente && gastoCliente.tokens > 0 && (
            <span
              className="ml-2 inline-block rounded-full border-2 border-linha bg-superficie-2 px-2 py-0.5 font-bold text-tinta"
              title={`Soma de todas as respostas da IA deste cliente: ${fmtTokens(gastoCliente.lidos)} lidos (prompt, base, histórico e mensagens) e ${fmtTokens(gastoCliente.escritos)} escritos (as respostas)`}
            >
              IA no total: {fmtTokens(gastoCliente.tokens)} tokens (
              {fmtTokens(gastoCliente.lidos)} lidos ·{" "}
              {fmtTokens(gastoCliente.escritos)} escritos) ·{" "}
              {usd(gastoCliente.micro)} · {gastoCliente.respostas}{" "}
              {gastoCliente.respostas === 1 ? "resposta" : "respostas"}
            </span>
          )}
        </p>
        {so === "grupos" ? null : modo ? (
          <Link
            href={`/clinicas/${dono.id}/ia`}
            className="botao botao-secundario gap-2.5 px-3.5 py-1.5 text-sm"
            title="Trocar o modo na aba IA"
          >
            <Sinal estado={sinalModo[modo][0]} rotulo={sinalModo[modo][1]} />
            <span className="text-left leading-tight">
              <span className="block text-[0.8em] font-semibold text-tinta-suave">
                Trocar o modo na aba IA →
              </span>
            </span>
          </Link>
        ) : (
          <BotaoIa
            ligada={geral}
            rotulo={`IA de ${nomeDono}`}
            acao={acaoIaGeral.bind(null, dono, !geral)}
            confirmarAoLigar={avisoLigarGeral}
            confirmarAoDesligar={`Desligar a IA de ${nomeDono}? Ninguém recebe resposta automática até ligar de novo.`}
          />
        )}
      </div>

      {lista.length === 0 && vazio ? (
        vazio
      ) : lista.length === 0 ? (
        <div className="cartao px-4 py-8 text-center">
          <p className="font-titulo text-lg font-semibold">
            Nenhuma conversa ainda
          </p>
          <p className="mx-auto mt-1 max-w-prose text-tinta-suave">
            As conversas aparecem aqui sozinhas quando o n8n começar a gravar as
            mensagens no banco do painel.
          </p>
        </div>
      ) : (
        <div
          className={`grid gap-4 lg:grid-cols-[320px_1fr] ${alturaFixa ? "lg:min-h-0 lg:flex-1" : ""}`}
        >
          {/* lista de contatos (no celular, some quando uma conversa está aberta) */}
          <ul
            key={`${dono.id}|${so ?? ""}`}
            aria-label="Contatos"
            className={`cartao ${coluna} divide-y-2 divide-dashed divide-linha overflow-y-auto ${atual ? "hidden lg:block" : ""}`}
          >
            {lista.map((c) => {
              const aberto = c.id === atual?.id;
              const Icone = ehGrupo(c.telefone)
                ? Users
                : c.nome
                  ? null
                  : UserRound;
              return (
                <li key={c.id}>
                  <Link
                    href={hrefContato(c.id)}
                    scroll={false}
                    aria-current={aberto ? "true" : undefined}
                    className={`item-lista flex gap-3 px-3 py-2 ${aberto ? "bg-superficie-2" : ""}`}
                  >
                    <AvatarContato c={c} Icone={Icone} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-bold">
                          {nomeDoContato(c)}
                        </span>
                        {c.ultimaEm && (
                          <span className="shrink-0 text-xs text-tinta-suave">
                            {haQuanto(c.ultimaEm, agora)}
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-sm text-tinta-suave">
                        {c.ultimaOrigem && c.ultimaOrigem !== "paciente" && (
                          <strong>{nomeDeQuem(c.ultimaOrigem, dono)}: </strong>
                        )}
                        {c.ultimoTexto ?? "Sem mensagens"}
                      </span>
                      <span className="flex flex-wrap gap-1 empty:hidden [&:not(:empty)]:mt-1">
                        {c.transferida && (
                          <span className="inline-flex items-center gap-1 rounded-full border-2 border-contorno bg-atencao px-1.5 text-[11px] font-bold text-[#211d3a]">
                            <Headset aria-hidden className="size-3" /> esperando
                            humano
                          </span>
                        )}
                        {c.iaLigada && c.pausadaAte && c.pausadaAte > agora && (
                          <span className="rounded-full border-2 border-contorno bg-superficie px-1.5 text-[11px] font-bold">
                            IA parada nesta conversa
                          </span>
                        )}
                        {!c.iaLigada && (
                          <span className="rounded-full border-2 border-contorno bg-superficie px-1.5 text-[11px] font-bold">
                            Resposta desligada aqui
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
            {lista.length < totalContatos && lista.length >= qt && (
              <CarregarAoRolar href={comQuantos(selecionado ? hrefContatoBase(selecionado) : hrefListaBase, qt + PAGINA_CONTATOS) + (selecionado && ver && ver > PAGINA_MENSAGENS ? `&ver=${ver}` : "")} />
            )}
          </ul>

          {/* histórico */}
          <section
            className={`cartao flex ${coluna} min-h-80 flex-col ${atual ? "" : "hidden lg:flex"}`}
            aria-label="Histórico"
          >
            {atual ? (
              <>
                <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-dashed border-linha px-3 py-2">
                  <Link
                    href={hrefLista}
                    scroll={false}
                    className="grid size-8 place-items-center rounded-full hover:bg-superficie-2 lg:hidden"
                    aria-label="Voltar para os contatos"
                  >
                    <ArrowLeft className="size-5" />
                  </Link>
                  <AvatarContato
                    c={atual}
                    Icone={
                      ehGrupo(atual.telefone)
                        ? Users
                        : atual.nome
                          ? null
                          : UserRound
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-extrabold">
                      {nomeDoContato(atual)}
                    </p>
                    <p className="truncate text-xs text-tinta-suave">
                      {atual.grupoSyn
                        ? "Grupo da SYN"
                        : ehGrupo(atual.telefone)
                          ? "Grupo do WhatsApp"
                          : numeroVisivel(atual.telefone)}{" "}
                      · {atual.total}{" "}
                      {atual.total === 1 ? "mensagem" : "mensagens"}
                    </p>
                  </div>
                  {gastoConversa && (gastoConversa.tokens > 0 || gastoConversa.micro > 0) && (
                    <p
                      className="rounded-full border-2 border-linha bg-superficie-2 px-2.5 py-0.5 text-xs font-bold tabular-nums"
                      title={ehGrupo(atual.telefone) ? "Tokens e custo da IA neste grupo: leitura das mensagens, respostas e áudios (contado desde 23/12/2026)" : "Tokens e custo da IA nesta conversa"}
                    >
                      {ehGrupo(atual.telefone) ? "IA neste grupo" : "IA nesta conversa"}: {fmtTokens(gastoConversa.tokens)}{" "}
                      tokens ({fmtTokens(gastoConversa.lidos)} lidos ·{" "}
                      {fmtTokens(gastoConversa.escritos)} escritos) ·{" "}
                      {usd(gastoConversa.micro)}
                    </p>
                  )}
                  {/* parada por humano assumiu/pediu uma pessoa = desligado; ligar aqui religa e avisa o grupo */}
                  {so !== "grupos" && <BotaoIa
                    tamanho="pequeno"
                    ligada={
                      atual.iaLigada && !(aberta?.ate && aberta.ate > agora)
                    }
                    rotulo="Resposta neste contato"
                    acao={
                      atual.iaLigada && aberta?.ate && aberta.ate > agora
                        ? acaoVoltarIa.bind(null, dono, aberta.id)
                        : acaoIaContato.bind(
                            null,
                            dono,
                            atual.id,
                            !atual.iaLigada,
                          )
                    }
                  />}
                  <Formulario
                    acao={acaoApagarConversa.bind(null, dono, atual.id)}
                    textoBotao="Apagar conversa"
                    textoEnviando="Apagando…"
                    variante="discreto"
                    confirmar={`Apagar TODA a conversa com ${nomeDoContato(atual)}? As mensagens somem do painel e a IA esquece tudo o que foi falado. No celular, apague a conversa no próprio WhatsApp. Não dá para desfazer.`}
                  />
                </header>
                {controle?.(atual)}
                {aberta?.ate && aberta.ate > agora && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-dashed border-linha bg-atencao/20 px-3 py-2 text-sm">
                    <p className="min-w-0 flex-1 basis-60">
                      <strong>🙋 Humano assumiu:</strong> a IA está parada nesta
                      conversa. Volta sozinha às{" "}
                      {aberta.ate.toLocaleTimeString("pt-BR", {
                        timeZone: FUSO,
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {aberta.codigo && temAlertas
                        ? ` ou com “IA ${aberta.codigo}” no grupo de alertas`
                        : ""}
                      .
                      {/* 09/12/2026: sem grupo de alertas o código não serve para nada: mostra o que falta */}
                      {!temAlertas && dono.tipo === "clinica" && (
                        <>
                          {" "}
                          Falta criar o grupo de alertas (é nele que vocês ficam sabendo e fazem a IA voltar).{" "}
                          <Link
                            href={`/clinicas/${dono.id}/conversas?lista=grupos`}
                            className="font-bold underline"
                          >
                            Criar o grupo →
                          </Link>
                        </>
                      )}
                    </p>
                    <Formulario
                      acao={acaoVoltarIa.bind(null, dono, aberta.id)}
                      textoBotao="Voltar ao atendimento com IA"
                      textoEnviando="Voltando…"
                      className="shrink-0"
                    />
                  </div>
                )}
                {!respondendo && atual.iaLigada && (
                  <p className="border-b-2 border-dashed border-linha bg-superficie-2 px-3 py-1.5 text-xs">
                    As respostas de {nomeDono} estão desligadas, então ninguém
                    recebe resposta automática (nem este contato).
                  </p>
                )}
                {/* coluna invertida: abre já no fim e continua no fim quando chega mensagem nova */}
                <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto rounded-b-[inherit] bg-superficie-2/40 px-3 py-3">
                  <ol className="space-y-2">
                    {temMais && atual && (
                      <li className="text-center">
                        <Link
                          href={`${hrefContato(atual.id)}&ver=${quantas + PAGINA_MENSAGENS}`}
                          scroll={false}
                          className="inline-flex rounded-full border-2 border-linha bg-superficie px-3 py-1 text-xs font-bold text-tinta-suave hover:text-tinta"
                        >
                          Ver mensagens anteriores
                        </Link>
                      </li>
                    )}
                    {historico.map((m, i) => (
                      <Mensagem
                        key={m.id}
                        m={m}
                        anterior={historico[i - 1]}
                        proxima={historico[i + 1]}
                        agora={agora}
                        dono={dono}
                        grupo={ehGrupo(atual.telefone)}
                        daSyn={!!atual.grupoSyn}
                      />
                    ))}
                  </ol>
                </div>
              </>
            ) : (
              <p className="m-auto px-6 text-center text-tinta-suave">
                Escolha um contato para ler a conversa.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function Mensagem({
  m,
  anterior,
  proxima,
  agora,
  dono,
  grupo = false,
  daSyn = false,
}: {
  m: MensagemDoHistorico;
  anterior?: MensagemDoHistorico;
  proxima?: MensagemDoHistorico;
  agora: Date;
  dono: Dono;
  grupo?: boolean;
  daSyn?: boolean;
}) {
  const quem = QUEM[m.origem];
  // grupo (10/12/2026): mostra QUEM escreveu (nome do WhatsApp e número), não "Contato"; o que sai pelo
  // número da SYN num grupo da SYN é "SYN"
  const pessoaNoGrupo = grupo && m.origem === "paciente";
  const rotulo = pessoaNoGrupo
    ? m.autorNome?.trim() || (m.autorNumero ? telefone(m.autorNumero) : "Participante")
    : grupo && daSyn && m.origem === "humano"
      ? "SYN"
      : nomeDeQuem(m.origem, dono);
  const corNome = pessoaNoGrupo ? corDoAutor(m.autorNumero || m.autorNome || "?") : undefined;
  const novoDia = !anterior || diaDe(anterior.criadaEm) !== diaDe(m.criadaEm);
  const direita = quem.lado === "direita";
  // o n8n às vezes grava o autor igual à origem ("IA"): não repetir "IA · IA"
  const autor = pessoaNoGrupo
    ? m.autorNome?.trim() && m.autorNumero
      ? telefone(m.autorNumero)
      : null
    : m.autorNome && m.autorNome.trim().toLowerCase() !== rotulo.toLowerCase()
      ? m.autorNome
      : null;
  // mensagem do cliente que ninguém respondeu (a seguinte também é do cliente, ou não veio nada)
  const semResposta =
    m.origem === "paciente" &&
    (!proxima || proxima.origem === "paciente") &&
    agora.getTime() - m.criadaEm.getTime() > SEM_RESPOSTA_APOS_MS;
  return (
    <>
      {novoDia && (
        <li className="py-1 text-center">
          <span className="rounded-full bg-superficie-2 px-3 py-0.5 text-xs font-bold text-tinta-suave first-letter:uppercase">
            {rotuloDia(m.criadaEm, agora)}
          </span>
        </li>
      )}
      <li className={`flex ${direita ? "justify-end" : "justify-start"}`}>
        <div
          className={`max-w-[85%] rounded-2xl border border-linha px-3 py-1.5 text-[15px] ${quem.cor}`}
        >
          <p className="text-xs font-extrabold" style={corNome ? { color: corNome } : undefined}>
            {rotulo}
            {autor && (
              <span className="font-semibold text-tinta-suave"> · {autor}</span>
            )}
          </p>
          {m.origem === "ia" && m.tokens !== null && (
            <p
              className="text-[11px] font-semibold text-tinta-suave tabular-nums"
              title="Lidos = o que a IA leu para responder (prompt, comportamento, base, histórico e a mensagem). Escritos = a resposta."
            >
              {Number(m.tokens).toLocaleString("pt-BR")} tokens (
              {Number(m.tokensLidos ?? 0).toLocaleString("pt-BR")} lidos ·{" "}
              {Number(m.tokensEscritos ?? 0).toLocaleString("pt-BR")} escritos)
              · {usd(Number(m.custoMicro ?? 0))}
            </p>
          )}
          <TextoWhatsapp texto={m.texto} />
          <p className="mt-0.5 flex items-center justify-end gap-2 text-[11px] text-tinta-suave tabular-nums">
            {semResposta && (
              <span
                className="inline-flex items-center gap-0.5 font-bold"
                title={porQueSemResposta(m.iaStatus, m.iaMotivo)}
              >
                <BellOff aria-hidden className="size-3" /> sem resposta ({porQueSemResposta(m.iaStatus, m.iaMotivo)})
              </span>
            )}
            {hora(m.criadaEm)}
            {/* API oficial (03/12/2026): ✓ enviada, ✓✓ entregue, ✓✓ azul lida, ! falhou */}
            {m.direcao === "saida" && m.statusEntrega && (
              <span
                title={
                  m.statusEntrega === "failed"
                    ? `Não foi entregue${m.statusErro ? `: ${m.statusErro}` : ""}`
                    : m.statusEntrega === "read"
                      ? "Lida"
                      : m.statusEntrega === "delivered"
                        ? "Entregue"
                        : "Enviada"
                }
                className={`font-bold ${m.statusEntrega === "read" ? "text-[#53bdeb]" : m.statusEntrega === "failed" ? "text-falha" : ""}`}
              >
                {m.statusEntrega === "failed"
                  ? "⚠ não entregue"
                  : m.statusEntrega === "sent"
                    ? "✓"
                    : "✓✓"}
              </span>
            )}
          </p>
        </div>
      </li>
    </>
  );
}

/** Foto do WhatsApp do contato (ou a inicial / ícone quando não tem). */
function AvatarContato({
  c,
  Icone,
}: {
  c: { nome: string | null; telefone: string; foto: string | null };
  Icone: typeof Users | null;
}) {
  if (c.foto) {
    // eslint-disable-next-line @next/next/no-img-element -- imagem pequena guardada no banco (data URL)
    return (
      <img
        src={c.foto}
        alt=""
        className="size-10 shrink-0 rounded-full border-2 border-contorno object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-contorno bg-secundaria font-titulo font-extrabold text-[#211d3a]"
    >
      {Icone ? (
        <Icone className="size-5" strokeWidth={2.5} />
      ) : (
        nomeDoContato(c).slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
