import { extrairSinais } from "./sinais-ia";
import Anthropic from "@anthropic-ai/sdk";
import { blocoAgora, ROTULO_AGORA } from "./agenda-ia";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa } from "@/db/schema";
import {
  custoDoUso,
  modeloDaTabela,
  tokensEscritos,
  tokensLidos,
  type UsoIa,
} from "./ia-modelos";
import { lerChave } from "./integracoes/chaves";
import { avisoJaValendo, AVISO_CONFIRMOU_SEM_MARCAR, AVISO_RESERVA_SEM_FAZER, AVISO_SEM_AGENDA_CONFIRMOU, TEXTO_SEGURO_SEM_MARCAR, TEXTO_SEGURO_SEM_RESERVAR, confirmouSemMarcar, type FerramentaIa, type ResultadoFerramenta } from "./agenda-ferramentas";

/**
 * Simulador de prompt (aba IA): o painel pergunta direto à Claude (API da Anthropic, chave em
 * Configurações → APIs) o que a IA responderia. NÃO envia no WhatsApp, NÃO grava conversas, NÃO
 * soma no gasto do mês. O histórico fica só na tela.
 *
 * O pedido é montado por `montarPedidoIa`, que é exatamente o que o motor do n8n deve mandar no
 * WhatsApp (docs/specs/contrato-n8n.md → "Pedido para a IA"): o prompt vai como instrução de
 * sistema SEM NADA acrescentado, para a IA obedecer só ao que vocês escreveram.
 */
export const HISTORICO_MAX = 30;
export const MAX_TOKENS = 2048;

/** `nota` (05/12/2026): o que a IA fez de verdade naquela mensagem (ex.: marcou), para ela não esquecer. */
export type FalaSimulada = { de: "cliente" | "ia"; texto: string; em: string; nota?: string };

/**
 * Mensagens de dias anteriores ganham o dia na frente (26/12/2026, Rock's: a IA leu um "amanhã" escrito 6 dias
 * antes como se fosse de agora). Só na 1ª fala do contato de cada dia que já passou.
 */
export function marcarDias(falas: FalaSimulada[], agora: Date, fuso?: string): FalaSimulada[] {
  const dia = (d: Date) => blocoAgora(d, fuso).match(/([^ ]+, \d{2}\/\d{2})\/\d{4}/)?.[1] ?? "";
  let anterior = dia(agora);
  const hoje = anterior;
  return falas.map((f) => {
    const d = f.em ? dia(new Date(f.em)) : hoje;
    if (f.de !== "cliente" || d === hoje || d === anterior) return f;
    anterior = d;
    return { ...f, texto: `[mensagem de ${d}] ${f.texto}` };
  });
}

const SILENCIO_CONVERSA_NOVA_MS = 6 * 60 * 60_000;
const CONSULTA_MAX = 3_800; // cabe no corte de 4000 letras por fala do montarPedidoIa

/** Só um cumprimento ("Boa noite", "oi, tudo bem?")? "Beleza", "ok" e "obrigado" não contam: podem ser resposta. */
export function soCumprimento(texto: string) {
  const t = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const resto = t.replace(/\b(o+i+e*|ola+|opa|e ai|eai|hey|hello|bom dia|boa tarde|boa noite)\b/g, " ");
  if (resto === t) return false;
  return resto.split(" ").filter(Boolean).every((p) => /^(tudo|td|bem|bom|como|vai|vc|vcs|voce|voces|esta|estao|gente|pessoal|amigo|amiga|moco|moca)$/.test(p));
}

/**
 * CONVERSA NOVA (01/01/2027, Rock's: a pessoa só disse "Boa noite" e a IA foi corrigir o prazo de uma entrega de
 * dias antes). Mudou o dia E passaram 6 h sem ninguém escrever = conversa nova. O que veio antes sai das falas:
 * - a pessoa só cumprimentou: a IA nem recebe o assunto antigo;
 * - disse mais alguma coisa: vai num texto de consulta, para "pode ser" no dia seguinte ainda fazer sentido.
 * Um lembrete ou recado NOSSO que abriu a conversa nova vai sempre (ela pode estar respondendo a ele).
 */
export function separarConversaNova(falas: FalaSimulada[], nova: { texto: string; em: Date }, fuso?: string): FalaSimulada[] {
  const dia = (d: Date) => blocoAgora(d, fuso).match(/([^ ]+, \d{2}\/\d{2})\/\d{4}/)?.[1] ?? "";
  const em = (i: number) => (i < falas.length ? new Date(falas[i].em) : nova.em);
  let corte = 0;
  for (let i = falas.length; i > 0 && !corte; i--)
    if (em(i).getTime() - em(i - 1).getTime() >= SILENCIO_CONVERSA_NOVA_MS && dia(em(i)) !== dia(em(i - 1))) corte = i;
  if (!corte) return falas;
  let inicio = corte; // a conversa nova começa na 1ª fala da pessoa
  while (inicio < falas.length && falas[inicio].de === "ia") inicio++;
  const atuais = falas.slice(inicio);
  const cumprimento = [...atuais.filter((f) => f.de === "cliente").map((f) => f.texto), nova.texto].every(soCumprimento);
  const linhas = falas
    .slice(cumprimento ? corte : 0, inicio)
    .filter((f) => f.texto.trim())
    .map((f) => `${dia(new Date(f.em))} | ${f.de === "cliente" ? "Pessoa" : "Empresa"}: ${f.texto.trim().replace(/\s+/g, " ").slice(0, 500)}${f.nota ? ` (feito no sistema: ${f.nota.replace(/[[\]]/g, "")})` : ""}`);
  while (linhas.length > 1 && linhas.join("\n").length > CONSULTA_MAX - 200) linhas.shift(); // ficam as mais novas
  if (!linhas.length) return atuais;
  return [{ de: "cliente", texto: `[CONVERSA ANTERIOR, só para consulta]\n${linhas.join("\n")}\n[FIM DA CONVERSA ANTERIOR. Daqui para baixo é a conversa de agora]`, em: "" }, ...atuais];
}

/** O que a IA fez pelas ferramentas nesta resposta, numa linha ("" se nada). */
export function notaDasAcoes(acoes: { ok: boolean; acao?: string; texto: string }[]) {
  return acoes
    .filter((a) => a.ok && a.acao)
    .map((a) => a.texto.replace(/\s*(Agora confirme para a pessoa|Pode confirmar)\.?\s*$/i, "").trim())
    .join(" | ")
    .slice(0, 600);
}
export type PedidoSimulacao = {
  prompt: string;
  versaoPrompt: "rascunho" | "publicado";
  historico: FalaSimulada[];
  mensagem: string;
  /** Teste da aba Reservas (18/12/2026): reserva de teste mesmo com as reservas desligadas. */
  testarReservas?: boolean;
};
export type RespostaSimulacao =
  | {
      ok: true;
      resposta: string;
      /** O que ela fez de verdade (marcou, remarcou…), guardado junto da fala. */
      nota?: string;
      partes?: string[];
      modelo: string;
      custoUsd: number | null;
      tokensEntrada: number;
      tokensSaida: number;
      /** De onde vieram os tokens lidos (11/12/2026), aproximado pelo tamanho de cada parte. */
      entradaDetalhe?: EntradaDetalhe;
      /** Quanto custou cada parte, em dólares (11/12/2026); soma = custoUsd. */
      custoPartes?: CustoPartes;
    }
  | { ok: false; erro: string };

export type EntradaDetalhe = { regras: number; conversa: number; mensagem: number; ferramentas: number; doCache: number };

/**
 * Divide os tokens lidos do 1º pedido entre regras+prompt (com a lista de ferramentas), a conversa até
 * ali e a mensagem nova, na proporção do tamanho de cada uma (a soma bate com o total). O que a IA leu
 * a mais nas voltas das ferramentas (consultar/marcar na agenda) vira "ferramentas".
 */
export function detalharEntrada(
  primeiraLeitura: number,
  totalLido: number,
  doCache: number,
  tamanhos: { regras: number; conversa: number; mensagem: number },
): EntradaDetalhe {
  const soma = Math.max(1, tamanhos.regras + tamanhos.conversa + tamanhos.mensagem);
  const conversa = Math.round((primeiraLeitura * tamanhos.conversa) / soma);
  const mensagem = Math.round((primeiraLeitura * tamanhos.mensagem) / soma);
  return { regras: Math.max(0, primeiraLeitura - conversa - mensagem), conversa, mensagem, ferramentas: Math.max(0, totalLido - primeiraLeitura), doCache };
}

export type CustoPartes = { regras: number; conversa: number; mensagem: number; ferramentas: number; resposta: number };

/**
 * QUANTO CUSTOU CADA PARTE, EM DÓLARES (11/12/2026, pedido do Matheus: "os tokens gastos em dólares,
 * da minha mensagem até a mensagem da IA"). A resposta (escrita) tem preço próprio; o que veio do
 * cache é a parte fixa (regras e prompt), mais barata; o resto do que foi lido se divide entre as
 * partes pela quantidade de tokens de cada uma. A soma bate com o custo total.
 */
export function custoPorParte(modelo: string, usos: UsoIa[], d: EntradaDetalhe): CustoPartes | null {
  const m = modeloDaTabela(modelo);
  if (!m) return null;
  let total = 0;
  let resposta = 0;
  let cache = 0;
  for (const u of usos) {
    const mult = m.acimaDe100mil && tokensLidos(u) > 100_000 ? m.acimaDe100mil : 1;
    total += custoDoUso(modelo, u) ?? 0;
    resposta += ((u.output_tokens ?? 0) * m.saidaUsd * mult) / 1_000_000;
    cache += ((u.cache_read_input_tokens ?? 0) * m.cacheLeituraUsd * mult) / 1_000_000;
  }
  const resto = Math.max(0, total - resposta - cache);
  const semCache = { regras: Math.max(0, d.regras - d.doCache), conversa: d.conversa, mensagem: d.mensagem, ferramentas: d.ferramentas };
  const soma = semCache.regras + semCache.conversa + semCache.mensagem + semCache.ferramentas;
  const parte = (t: number) => (soma ? (resto * t) / soma : 0);
  return {
    regras: cache + (soma ? parte(semCache.regras) : resto),
    conversa: parte(semCache.conversa),
    mensagem: parte(semCache.mensagem),
    ferramentas: parte(semCache.ferramentas),
    resposta,
  };
}

/** O mínimo do cliente da Anthropic que o simulador usa (nos testes, uma versão de mentira). */
export type ClienteIa = Pick<Anthropic, "beta">;
export const criarClienteIa = (apiKey: string): ClienteIa =>
  new Anthropic({ apiKey, maxRetries: 1, timeout: 60_000 });

/**
 * Monta o pedido para a IA (o mesmo formato para o simulador e para o motor do n8n):
 * - `system` = o prompt, exatamente como foi escrito (sozinho), ou blocos antes dele (comportamento,
 *   agenda, base de dados — ver ia-contexto.ts) com o prompt intacto por último;
 * - mensagens = as últimas falas (contato → "user", IA → "assistant") + a mensagem nova;
 * - começa sempre por uma fala do contato e junta falas seguidas do mesmo lado.
 */
const dinamico = (t: string) =>
  t.startsWith(ROTULO_AGORA) || t.startsWith("Agenda consultada agora");
function ultimoFixo(blocos: string[]) {
  // 11/12/2026: o cache vale até o bloco ANTES do primeiro que muda (data/agenda); o que vem depois
  // (ficha da pessoa, horários dela…) fica fora, senão o cache quebrava a cada resposta
  const i = blocos.findIndex(dinamico);
  if (i > 0) return i - 1;
  if (i === 0) return -1;
  return blocos.length - 1;
}

/** Bloco FIXO (igual em toda resposta) entra antes da data/agenda, para ficar no cache. */
export function comBlocoFixo(sistema: string | string[], bloco: string): string[] {
  const blocos = typeof sistema === "string" ? [sistema] : [...sistema];
  const i = blocos.findIndex(dinamico);
  blocos.splice(i < 0 ? blocos.length : i, 0, bloco);
  return blocos;
}

function montarSystem(sistema: string | string[]) {
  if (typeof sistema === "string")
    return sistema.trim() ? { system: sistema } : {};
  const blocos = sistema.filter((t) => t.trim());
  if (!blocos.length) return {};
  return {
    // a marca de cache vai no último bloco FIXO: data, hora e agenda (no fim) mudam a cada resposta
    system: blocos.map((text, i) => ({
      type: "text" as const,
      text,
      ...(i === ultimoFixo(blocos)
        ? { cache_control: { type: "ephemeral" as const } }
        : {}),
    })),
  };
}

/** Modelos que aceitam a troca automática de modelo quando um filtro recusa (documentação da Anthropic). */
export const aceitaFallback = (modelo: string) =>
  /^claude-(opus-5-5|sonnet-5-5|opus-5|fable-5)/.test(modelo);

export function montarPedidoIa(
  modelo: string,
  sistema: string | string[],
  historico: FalaSimulada[],
  mensagem: string,
) {
  const falas = [
    ...historico.slice(-HISTORICO_MAX),
    { de: "cliente" as const, texto: mensagem, em: "" },
  ]
    .map((f) => ({
      role: f.de === "cliente" ? ("user" as const) : ("assistant" as const),
      // a nota vai como marca escondida no fim da fala da IA (extrairSinais tira se ela repetir)
      content: `${f.texto.trim().slice(0, 4000)}${f.de === "ia" && "nota" in f && f.nota ? `\n[[SYN:FEITO|${f.nota.replace(/[[\]]/g, "")}]]` : ""}`,
    }))
    .filter((f) => f.content);
  while (falas.length && falas[0].role !== "user") falas.shift();
  const messages: { role: "user" | "assistant"; content: string }[] = [];
  for (const f of falas) {
    const ultima = messages.at(-1);
    if (ultima && ultima.role === f.role) ultima.content += `\n${f.content}`;
    else messages.push({ ...f });
  }
  return {
    model: modelo,
    max_tokens: MAX_TOKENS,
    // blocos: o último leva a marca de cache (as próximas respostas leem o mesmo texto mais barato).
    // Prompt vazio (IA "crua") e nada mais: vai sem `system`.
    ...montarSystem(sistema),
    messages,
    // conversa de atendimento: esforço baixo já responde bem e sai mais barato e rápido
    output_config: { effort: "low" as const },
    // se a IA recusar por um filtro de segurança, a Anthropic tenta outro modelo sozinha. SÓ nos
    // modelos que aceitam (03/12/2026): o Haiku 5.5 não tem essa troca e o pedido com ela falhava
    ...(aceitaFallback(modelo)
      ? {
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default" as const,
        }
      : {}),
  };
}

export type Ferramentas = { lista: FerramentaIa[]; executar: (nome: string, entrada: Record<string, unknown>) => Promise<ResultadoFerramenta>;
  /** O que esta pessoa já tem gravado de verdade: falar disso não é confirmação falsa (26/12/2026). */
  jaValendo?: () => Promise<string[]>;
};
type Resposta = Anthropic.Beta.Messages.BetaMessage;
export const textoDa = (r: Resposta) => r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");

/**
 * Conversa com a IA deixando ela usar as ferramentas (04/12/2026: marcar de verdade na agenda). A IA pede
 * uma ferramenta → o painel executa → devolve o resultado → ela continua, até escrever a resposta final.
 * Rede de segurança: se ela disser "marcado" sem nenhuma ferramenta ter marcado, volta UMA vez com um
 * aviso para ela marcar de verdade ou reescrever. Se a pessoa JÁ tem algo gravado (26/12/2026: a reserva foi
 * feita numa resposta que não saiu, porque ela escreveu de novo), o aviso mostra a lista, e a IA pode confirmar. Sem ferramentas, é um pedido só (igual a antes).
 */
export async function conversarIa(cliente: ClienteIa, pedido: ReturnType<typeof montarPedidoIa>, ferramentas: Ferramentas | null, maxVoltas = 5) {
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [...pedido.messages];
  const respostas: Resposta[] = [];
  const acoes: ResultadoFerramenta[] = [];
  let corrigiu = false;
  let jaTem: string[] = [];
  // 18/12/2026: só reservas de mesa (sem agenda) = o aviso e a frase segura falam de reserva
  const nomes = ferramentas?.lista.map((f) => f.name) ?? [];
  const soReserva = nomes.includes("reservar_mesa") && !nomes.includes("marcar_horario");
  const aviso = !ferramentas ? AVISO_SEM_AGENDA_CONFIRMOU : soReserva ? AVISO_RESERVA_SEM_FAZER : nomes.includes("reservar_mesa") ? `${AVISO_CONFIRMOU_SEM_MARCAR} Se for reserva de mesa, use reservar_mesa (ou alterar_reserva/cancelar_reserva).` : AVISO_CONFIRMOU_SEM_MARCAR;
  for (let volta = 0; ; volta++) {
    const r = (await cliente.beta.messages.create({ ...pedido, ...(ferramentas ? { tools: ferramentas.lista } : {}), messages })) as Resposta;
    respostas.push(r);
    const podeVoltar = volta < maxVoltas;
    if (r.stop_reason === "tool_use" && ferramentas && podeVoltar) {
      messages.push({ role: "assistant", content: r.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });
      const resultados: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
      for (const b of r.content) {
        if (b.type !== "tool_use") continue;
        const x = await ferramentas!.executar(b.name, (b.input ?? {}) as Record<string, unknown>);
        acoes.push(x);
        resultados.push({ type: "tool_result", tool_use_id: b.id, content: x.texto, is_error: !x.ok });
      }
      messages.push({ role: "user", content: resultados });
      continue;
    }
    const texto = textoDa(r);
    if (podeVoltar && !corrigiu && r.stop_reason !== "refusal" && confirmouSemMarcar(texto, acoes)) {
      corrigiu = true;
      jaTem = (await ferramentas?.jaValendo?.().catch(() => [])) ?? [];
      // 04/12/2026: vale também SEM ferramentas (Google não conectado): aí nada pode ter sido marcado
      messages.push({ role: "assistant", content: r.content as Anthropic.Beta.Messages.BetaContentBlockParam[] }, { role: "user", content: jaTem.length ? avisoJaValendo(aviso, jaTem) : aviso });
      continue;
    }
    // 04/12/2026 (conversa do Matheus): mesmo avisada, disse "marcado" sem marcar → frase segura no lugar
    if (corrigiu && ferramentas && !jaTem.length && confirmouSemMarcar(texto, acoes)) return { r, respostas, acoes, texto: soReserva ? TEXTO_SEGURO_SEM_RESERVAR : TEXTO_SEGURO_SEM_MARCAR };
    return { r, respostas, acoes, texto };
  }
}

/** Faz a simulação. Nunca lança: erro vira mensagem em português para mostrar na conversa. */
export async function simular(
  db: Db,
  clinicaId: string,
  p: PedidoSimulacao,
  criar: (apiKey: string) => ClienteIa = criarClienteIa,
  /** "Fale com a IA" num grupo de verdade: o gasto fica no grupo, não no simulador (23/12/2026). */
  onde: { tipo: "simulador" | "grupo"; conversaId?: string; contatoId?: string } = { tipo: "simulador" },
): Promise<RespostaSimulacao> {
  if (!p.mensagem.trim()) return { ok: false, erro: "Escreva uma mensagem." };
  const [ia] = await db
    .select({
      modelo: clinicaIa.modelo,
      ritmoModo: clinicaIa.ritmoModo,
      ritmo: clinicaIa.ritmo,
    })
    .from(clinicaIa)
    .where(eq(clinicaIa.clinicaId, clinicaId));
  if (!ia) return { ok: false, erro: "Cliente não encontrado." };
  if (!modeloDaTabela(ia.modelo))
    return {
      ok: false,
      erro: "Escolha o modelo da IA (abaixo, em “Modo IA: modelo e limite”) e salve.",
    };
  const chave = await lerChave(db, "ANTHROPIC_API_KEY");
  if (!chave)
    return {
      ok: false,
      erro: "Falta a chave da Anthropic: Configurações → APIs → “Chave da Anthropic (Claude)”.",
    };

  try {
    const { montarSistema } = await import("./ia-contexto");
    // FIEL AO WHATSAPP (03/12/2026): a mesma montagem, inclusive a instrução de quebrar em partes no modo realista
    let sistema = await montarSistema(db, clinicaId, p.prompt, new Date(), p.testarReservas ? "sempre" : true);
    const { BLOCO_PARTES, dividirResposta, lerRitmo } =
      await import("./ritmo-ia");
    // quebrar em partes ou não: só o Ritmo das respostas (o nicho "Mensagens picotadas" saiu em 11/12/2026)
    const realista = ia.ritmoModo === "realista";
    const maxPartes = lerRitmo(ia.ritmo).maxPartes;
    if (realista) {
      const { ROTULO_AGORA } = await import("./agenda-ia");
      const blocos = typeof sistema === "string" ? [sistema] : [...sistema];
      const i = blocos.findIndex((b) => b.startsWith(ROTULO_AGORA));
      blocos.splice(i < 0 ? blocos.length : i, 0, BLOCO_PARTES);
      sistema = blocos;
    }
    // conversa ao vivo (11/12/2026): ler tudo, não perguntar o que a pessoa já disse
    {
      const { BLOCO_CONVERSA_VIVA } = await import("./sinais-ia");
      sistema = comBlocoFixo(sistema, BLOCO_CONVERSA_VIVA);
    }
    // agenda real ligada: as ferramentas conferem de verdade, mas no teste não gravam nada (04/12/2026)
    const { ferramentasDaAgenda } = await import("./agenda-ferramentas");
    // reservas de mesa (18/12/2026): no teste, a reserva é gravada como TESTE (não ocupa lugar) e o grupo recebe o aviso TESTE
    const { blocoReservasDaPessoa, ferramentasDeReserva, juntarFerramentas } = await import("./reservas-ferramentas");
    {
      const minhas = await blocoReservasDaPessoa(db, clinicaId, { simulacao: p.testarReservas ? "sempre" : true, contatoId: null, conversaId: null, telefone: "", agora: new Date() });
      if (minhas) sistema = [...(typeof sistema === "string" ? [sistema] : sistema), minhas];
    }
    const ferramentas = juntarFerramentas(
      await ferramentasDaAgenda(db, clinicaId, { simulacao: true, contatoId: null, conversaId: null, nome: "Teste do simulador", telefone: "simulador", agora: new Date() }),
      await ferramentasDeReserva(db, clinicaId, { simulacao: p.testarReservas ? "sempre" : true, contatoId: null, conversaId: null, telefone: "", agora: new Date() }),
    );
    const conversa = await conversarIa(criar(chave), montarPedidoIa(ia.modelo, sistema, p.historico, p.mensagem), ferramentas);
    const r = conversa.r;
    // o gasto do teste também é gasto de verdade: vai para o livro (03/12/2026)
    const { contarCusto } = await import("./ia-atendente");
    // tokens lidos = prompt + comportamento + base + histórico + mensagem, inclusive o que veio do cache
    const usoE = conversa.respostas.reduce((t, x) => t + tokensLidos(x.usage), 0);
    const usoS = conversa.respostas.reduce((t, x) => t + tokensEscritos(x.usage), 0);
    const custos = conversa.respostas.map((x) => custoDoUso(ia.modelo, x.usage));
    const custo = custos.some((c) => c === null) ? null : custos.reduce<number>((t, c) => t + (c ?? 0), 0);
    await contarCusto(db, clinicaId, Math.round((custo ?? 0) * 1_000_000), {
      ...onde,
      modelo: r.model,
      entrada: usoE,
      saida: usoS,
    });
    if (r.stop_reason === "refusal") {
      return {
        ok: false,
        erro: "A IA se recusou a responder essa mensagem (filtro de segurança da Anthropic). Reformule o teste ou o prompt.",
      };
    }
    // a marca escondida dos avisos não aparece no teste (igual ao WhatsApp)
    const sinais = extrairSinais(conversa.texto, true);
    const bruto = sinais.texto;
    // arquivo que a IA mandaria (18/12/2026): no teste aparece como um aviso no fim da resposta
    let arquivosTeste: string[] = [];
    if (sinais.arquivos.length) {
      const { acharArquivoPeloNome, arquivosEnviaveis } = await import("./ia-contexto");
      const lista = await arquivosEnviaveis(db, clinicaId);
      arquivosTeste = sinais.arquivos.map((n) => acharArquivoPeloNome(lista, n)?.nome).filter((n): n is string => !!n);
    }
    const partes = realista
      ? dividirResposta(bruto, maxPartes)
      : [
          bruto
            .replace(/\[\[SYN:PARTE\]\]/g, "")
            .replace(/\n{3,}/g, "\n\n")
            .trim(),
        ];
    for (const n of arquivosTeste) partes.push(`📎 [aqui a IA manda o arquivo “${n}”]`);
    const resposta = partes.join("\n\n");
    const entrada = usoE;
    const pedidoFeito = montarPedidoIa(ia.modelo, sistema, p.historico, p.mensagem);
    const entradaDetalhe = detalharEntrada(
      conversa.respostas[0] ? tokensLidos(conversa.respostas[0].usage) : 0,
      usoE,
      conversa.respostas.reduce((t, x) => t + (x.usage?.cache_read_input_tokens ?? 0), 0),
      {
        regras: [sistema].flat().join("").length + (ferramentas ? JSON.stringify(ferramentas.lista).length : 0),
        conversa: pedidoFeito.messages.slice(0, -1).reduce((t, m) => t + m.content.length, 0),
        mensagem: pedidoFeito.messages.at(-1)?.content.length ?? 0,
      },
    );
    const saida = usoS;
    const custoPartes =
      custoPorParte(
        ia.modelo,
        conversa.respostas.map((x) => x.usage),
        entradaDetalhe,
      ) ?? undefined;
    return {
      ok: true,
      resposta: resposta || "(a IA não escreveu nada)",
      nota: notaDasAcoes(conversa.acoes) || undefined,
      partes: partes.filter(Boolean),
      modelo: r.model,
      custoUsd: custo,
      tokensEntrada: entrada,
      tokensSaida: saida,
      entradaDetalhe,
      custoPartes,
    };
  } catch (e) {
    return { ok: false, erro: explicarErro(e) };
  }
}

/** Erro da API → frase em português (do mais específico para o mais geral). */
function explicarErro(e: unknown): string {
  if (
    e instanceof Anthropic.AuthenticationError ||
    e instanceof Anthropic.PermissionDeniedError
  ) {
    return "A Anthropic recusou a chave. Confira a “Chave da Anthropic (Claude)” em Configurações → APIs.";
  }
  if (e instanceof Anthropic.NotFoundError)
    return "Esse modelo não está disponível para a chave cadastrada. Escolha outro modelo.";
  if (e instanceof Anthropic.RateLimitError)
    return "Muitos pedidos seguidos (limite da Anthropic). Espere alguns segundos e tente de novo.";
  if (e instanceof Anthropic.BadRequestError)
    return `A Anthropic recusou o pedido: ${e.message.slice(0, 200)}`;
  if (e instanceof Anthropic.APIConnectionError)
    return "Sem conexão com a Anthropic agora. Tente de novo em instantes.";
  if (e instanceof Anthropic.APIError)
    return `A Anthropic respondeu erro ${e.status ?? ""}. Tente de novo em instantes.`.replace(
      "  ",
      " ",
    );
  return e instanceof Error ? e.message : "Erro desconhecido.";
}
