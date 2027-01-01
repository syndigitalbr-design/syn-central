import { anotarPulo } from "./ia-atendente-loop";
import { AUTOR_AUTOMATICA } from "./pausa-humana";
import { dentroDoHorario, iaAtendeAgora } from "./regras";
export { dentroDoHorario };
import { whatsappPronto } from "./whatsapp/provedor";
import { duracaoDoServico, lerConfigAgenda } from "./agenda-config";
import type { GoogleAgenda } from "./agenda-contato";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import type { Db } from "@/db";
import {
  clinicaIa,
  clinicaRegras,
  clinicas,
  clinicaWhatsapp,
  contatos,
  conversas,
  custosIa,
  followupsIa,
  mensagens,
  preferencias,
  respostasIa,
  eventos,
  enviosIa,
  gastosIa,
  TIPOS_GASTO_IA,
} from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { avancarSozinho } from "./cliente/crm";
import { BLOCO_AGUARDANDO_EQUIPE, extrairSinais, mesmoAssunto } from "./sinais-ia";
import { registrarAuditoria } from "./auditoria";
import {
  custoDoUso,
  modeloDaTabela,
  tokensEscritos,
  tokensLidos,
} from "./ia-modelos";
import type { Evolution } from "./integracoes/evolution";
import { mesmoNumero } from "./numero-clinica";
import { conversaOcupada, rodarCarteiro } from "./carteiro-ia";
import {
  BLOCO_PARTES,
  contatoRapido,
  dividirResposta,
  lerRitmo,
  MARCA_PARTE,
  planoPadrao,
  planoRealista,
} from "./ritmo-ia";
import { ROTULO_AGORA } from "./agenda-ia";
import { ESPERA_TRANSCRICAO_MS, TRANSCREVENDO } from "./audio-ia";
import { esquecerAgenda, lerInicio, quandoLegivel } from "./agenda-ia";
import { contaAgendaDoCliente } from "./agenda-conta";
import type { ContaAgenda } from "./integracoes/google";

/** Cria o horário combinado na agenda do cliente (trocável nos testes). */
export type CriarEvento = (
  db: Db,
  conta: ContaAgenda,
  e: { titulo: string; inicio: Date; fim: Date; descricao: string; convidados?: string[] },
  fuso?: string,
) => Promise<string>;
const criarEventoGoogle: CriarEvento = async (db, conta, e, fuso) =>
  (await import("./integracoes/google")).criarEventoNaAgenda(db, conta, e, fuso);
import { montarSistema } from "./ia-contexto";
import { conversarIa, marcarDias, montarPedidoIa, notaDasAcoes, separarConversaNova, type ClienteIa, type FalaSimulada } from "./simulador";

/** Marca a nota do que a IA fez, guardada no motivo da resposta (respondida não usa motivo). */
const PREFIXO_NOTA = "fez: ";

/**
 * ATENDENTE DE IA DO PAINEL (23/11/2026): é quem responde no WhatsApp quando o cliente está no
 * modo IA. As mensagens chegam direto no painel (src/lib/whatsapp-entrada.ts) e ficam gravadas;
 * a cada 2 s o painel olha as mensagens novas de clientes no modo IA e, passados os segundos de
 * espera escolhidos na aba IA, responde com a Claude, usando EXATAMENTE o mesmo pedido do
 * simulador (prompt publicado + modelo, nada acrescentado). O que se vê no simulador é o que o
 * contato recebe. No histórico, só entram as respostas que a própria IA do painel deu (as
 * respostas automáticas antigas do n8n ficam de fora, para a IA não imitar).
 *
 * Regras (as mesmas do contrato com o n8n): resposta ligada para o contato, número fora dos
 * ignorados, dentro do horário, sem alguém da empresa respondendo pelo celular há pouco
 * (pausa humana), gasto abaixo do limite; nunca em grupo. Cada mensagem vira uma linha em
 * `respostas_ia` (impede responder duas vezes e guarda o motivo quando não respondeu).
 */
export const JANELA_MIN = 10;
/** Espera padrão (o cliente escolhe na aba IA): o contato para de digitar e vira uma resposta só. */
export const ESPERA_PADRAO_S = 5;
/** Limites da espera escolhida na aba IA. */
export const ESPERA_MIN_S = 0;
export const ESPERA_MAX_S = 300;

export type DepsAtendente = {
  evo: () => Promise<Evolution>;
  claude: (apiKey: string) => ClienteIa;
  chave: (db: Db) => Promise<string | undefined>;
  agora: () => Date;
  /** Cria o horário combinado na agenda do cliente (padrão: Google). */
  criarEvento?: CriarEvento;
  /** Remarca e apaga o horário na agenda do cliente (padrão: Google; nos testes, de mentira). */
  googleAgenda?: GoogleAgenda;
  /** Lê os horários ocupados na agenda (padrão: Google; nos testes, de mentira). */
  lerAgenda?: import("./agenda-ia").LerAgenda;
  /**
   * Produção: o carteiro roda no próprio relógio (ia-atendente-loop) e a rodada só agenda. Sem isto
   * (testes), a rodada já manda as partes vencidas e espera terminar.
   */
  carteiroSeparado?: boolean;
};

const FUSO_MS = 3 * 3600_000; // Brasília, UTC−3

/** Zera o gasto quando vira o mês (o painel cuida sozinho; não depende do n8n). */
async function virarMesSePreciso(db: Db, agora: Date) {
  const mes = new Date(agora.getTime() - FUSO_MS).toISOString().slice(0, 7);
  const [p] = await db
    .select()
    .from(preferencias)
    .where(eq(preferencias.chave, "ia.mes_do_gasto"));
  if (p?.valor === mes) return;
  if (p)
    await db
      .update(clinicaIa)
      .set({ gastoMesCentavos: 0, gastoMesMicrodolares: 0 });
  await db
    .insert(preferencias)
    .values({ chave: "ia.mes_do_gasto", valor: mes })
    .onConflictDoUpdate({
      target: preferencias.chave,
      set: { valor: mes, atualizadoEm: new Date() },
    });
}

async function cotacao(db: Db): Promise<number> {
  const [p] = await db
    .select()
    .from(preferencias)
    .where(eq(preferencias.chave, "ia.cotacao_dolar"));
  const v = Number(p?.valor);
  return Number.isFinite(v) && v > 0 ? v : 5.5;
}

/**
 * Soma o custo de uma chamada da IA no gasto do cliente: exato em milionésimos de dólar no mês e,
 * no financeiro (custos_ia), em reais sem perder centavos. Usado pelo atendente e pelo follow-up.
 */
export type DetalheGasto = {
  tipo: (typeof TIPOS_GASTO_IA)[number];
  modelo?: string | null;
  entrada?: number;
  saida?: number;
  conversaId?: string | null;
  contatoId?: string | null;
};

export async function contarCusto(
  db: Db,
  clinicaId: string,
  micro: number,
  detalhe: DetalheGasto = { tipo: "outro" },
) {
  // LIVRO DE GASTOS (03/12/2026): toda chamada paga fica registrada para sempre, mesmo se a conversa for apagada
  if (micro > 0 || (detalhe.entrada ?? 0) > 0) {
    await db.insert(gastosIa).values({
      clinicaId,
      conversaId: detalhe.conversaId ?? null,
      contatoId: detalhe.contatoId ?? null,
      tipo: detalhe.tipo,
      modelo: detalhe.modelo ?? null,
      tokensEntrada: detalhe.entrada ?? 0,
      tokensSaida: detalhe.saida ?? 0,
      custoMicrodolares: Math.max(0, micro),
    });
    avisarTelaMudou();
  }
  if (micro <= 0) return;
  const [ia] = await db
    .select({
      gasto: clinicaIa.gastoMesMicrodolares,
      pendente: clinicaIa.custoPendenteMicroreais,
    })
    .from(clinicaIa)
    .where(eq(clinicaIa.clinicaId, clinicaId));
  if (!ia) return;
  const gastoMicro = ia.gasto + micro;
  const pendenteReais = ia.pendente + Math.round(micro * (await cotacao(db)));
  const centavosReais = Math.floor(pendenteReais / 10_000);
  await db
    .update(clinicaIa)
    .set({
      gastoMesMicrodolares: gastoMicro,
      gastoMesCentavos: Math.floor(gastoMicro / 10_000),
      custoPendenteMicroreais: pendenteReais - centavosReais * 10_000,
    })
    .where(eq(clinicaIa.clinicaId, clinicaId));
  if (centavosReais > 0)
    await db.insert(custosIa).values({ clinicaId, centavos: centavosReais });
}

type Pendente = {
  id: string;
  conversaId: string;
  clinicaId: string;
  criadaEm: Date;
  texto: string;
  espera: number;
  ritmoModo: "padrao" | "realista";
  ritmo: unknown;
};

/** Uma rodada: responde o que tiver para responder. Devolve quantas respondeu e pulou. */
export async function rodarAtendente(
  db: Db,
  deps: DepsAtendente,
): Promise<{ respondidas: number; puladas: number; erros: number }> {
  const agora = deps.agora();
  await virarMesSePreciso(db, agora);
  const desde = new Date(
    agora.getTime() - (JANELA_MIN * 60 + ESPERA_MAX_S) * 1000,
  );

  // mensagens de contatos, recentes, de clientes no modo IA, que o atendente ainda não viu
  const candidatas = await db
    .select({
      id: mensagens.id,
      conversaId: mensagens.conversaId,
      clinicaId: mensagens.clinicaId,
      criadaEm: mensagens.criadaEm,
      texto: mensagens.texto,
      espera: clinicaIa.esperaSegundos,
      ritmoModo: clinicaIa.ritmoModo,
      ritmo: clinicaIa.ritmo,
    })
    .from(mensagens)
    .innerJoin(clinicaIa, eq(clinicaIa.clinicaId, mensagens.clinicaId))
    .where(
      and(
        isNotNull(mensagens.clinicaId),
        eq(mensagens.direcao, "entrada"),
        eq(mensagens.origem, "paciente"),
        gt(mensagens.criadaEm, desde),
        // modo IA ligado (privado e grupos liberados) OU um grupo com a IA ligada nele (10/12/2026: o
        // botão do grupo vale sozinho, mesmo com a IA do privado desligada; nunca liga o privado)
        or(
          eq(clinicaIa.modoResposta, "ia"),
          sql`exists (
            select 1 from conversas cg
            join contatos ct on ct.id = cg.contato_id
            join preferencias pg on pg.chave = 'ia-grupos:' || ct.clinica_id
            where cg.id = ${mensagens.conversaId}
              and ct.telefone like '%@g.us'
              and (
                (pg.valor->>'modo' = 'todos' and not coalesce(jsonb_exists(pg.valor->'bloqueados', ct.telefone), false))
                or (pg.valor->>'modo' = 'escolhidos' and coalesce(jsonb_exists(pg.valor->'liberados', ct.telefone), false))
              )
          )`,
        ),
        sql`not exists (select 1 from ${respostasIa} r where r.mensagem_id = ${mensagens.id})`,
      ),
    )
    .orderBy(asc(mensagens.criadaEm));

  const porConversa = new Map<string, Pendente[]>();
  for (const c of candidatas) {
    const lista = porConversa.get(c.conversaId) ?? [];
    lista.push(c as Pendente);
    porConversa.set(c.conversaId, lista);
  }

  const total = { respondidas: 0, puladas: 0, erros: 0 };
  for (const [, pendentes] of porConversa) {
    const ultima = pendentes.at(-1)!;
    // áudio ainda sendo transcrito: espera ele virar texto (no máximo 90 s)
    if (
      pendentes.some(
        (p) =>
          p.texto === TRANSCREVENDO &&
          agora.getTime() - p.criadaEm.getTime() < ESPERA_TRANSCRICAO_MS,
      )
    )
      continue;
    // ainda tem partes da resposta anterior para sair: termina o assunto antes (responde depois, tudo junto)
    if (await conversaOcupada(db, ultima.conversaId)) continue;
    // quanto esperar o contato parar de mandar (junta as mensagens picadas e responde de uma vez):
    // padrão = os 30% de silêncio do tempo escolhido; realista = o "juntar" do ritmo (normal ou rápido)
    // 05/12/2026 ("nenhum contato a IA responde"): um erro numa conversa não pode parar a fila de todos
    try {
      const ritmo = await ritmoDaVez(db, pendentes);
      if (agora.getTime() - ultima.criadaEm.getTime() < ritmo.juntarMs) continue;
      const r = await atenderConversa(db, deps, pendentes, agora, ritmo);
      total[r]++;
    } catch (e) {
      const motivo = (e instanceof Error ? e.message : "erro desconhecido").slice(0, 300);
      console.error("[atendente de IA] conversa", ultima.conversaId, motivo);
      // grava o erro na mensagem (aparece em Conversas) e segue para as outras
      await db
        .insert(respostasIa)
        .values(pendentes.map((p) => ({ mensagemId: p.id, clinicaId: p.clinicaId, conversaId: p.conversaId, status: "erro" as const, motivo })))
        .onConflictDoUpdate({ target: respostasIa.mensagemId, set: { status: "erro", motivo } })
        .catch(() => {});
      total.erros++;
    }
  }
  if (!deps.carteiroSeparado) await rodarCarteiro(db, deps, true);
  if (total.respondidas || total.puladas || total.erros) avisarTelaMudou();
  return total;
}

type RitmoDaVez = { juntarMs: number; rapido: boolean; pendente: Pendente };

/** O ritmo desta resposta: padrão (30% do tempo em silêncio) ou realista (normal ou rápido). */
async function ritmoDaVez(db: Db, pendentes: Pendente[]): Promise<RitmoDaVez> {
  const ultima = pendentes.at(-1)!;
  if (ultima.ritmoModo !== "realista")
    return { juntarMs: ultima.espera * 300, rapido: false, pendente: ultima };
  const cfg = lerRitmo(ultima.ritmo);
  // o contato respondeu a última fala da IA dentro da janela? → ritmo rápido (só acelera)
  const [ia] = await db
    .select({ em: mensagens.criadaEm })
    .from(mensagens)
    .where(
      and(
        eq(mensagens.conversaId, ultima.conversaId),
        eq(mensagens.origem, "ia"),
        lte(mensagens.criadaEm, pendentes[0].criadaEm),
      ),
    )
    .orderBy(desc(mensagens.criadaEm))
    .limit(1);
  const rapido = contatoRapido(
    ia?.em ?? null,
    pendentes[0].criadaEm,
    cfg.janelaRapida,
  );
  return {
    juntarMs: (rapido ? cfg.rapido : cfg.normal).juntarSeg * 1000,
    rapido,
    pendente: ultima,
  };
}

/** Liga o "digitando…" para o contato enquanto a IA pensa; devolve a função que desliga. Nunca falha. */
async function digitandoEnquantoPensa(
  db: Db,
  deps: DepsAtendente,
  w: import("./whatsapp/provedor").ConexaoCliente,
  telefone: string,
  mensagemId: string,
): Promise<() => Promise<void>> {
  try {
    const { provedorDoCliente, digitarEnquantoPensa } = await import("./whatsapp/provedor");
    const porta = await provedorDoCliente(db, w, deps.evo);
    // na Meta o "digitando" vai na mensagem do contato que está sendo respondida
    const respondendo =
      porta.tipo === "meta"
        ? ((await db.select({ w: mensagens.whatsappId }).from(mensagens).where(eq(mensagens.id, mensagemId)))[0]?.w ?? null)
        : null;
    return digitarEnquantoPensa(porta, telefone, respondendo);
  } catch {
    return async () => {};
  }
}

/**
 * Os arquivos que a IA mandou viram a marca de memória da fala dela ("arquivo já enviado: Cardápio"), e não
 * um texto "[documento] Cardápio": ela imitaria esse texto em vez de escrever a marca que envia de verdade.
 */
function juntarArquivos(falas: FalaSimulada[], arquivos: Set<string>): FalaSimulada[] {
  const r: FalaSimulada[] = [];
  for (const f of falas) {
    if (f.de !== "ia" || !arquivos.has(f.texto.trim())) {
      r.push(f);
      continue;
    }
    const nome = f.texto.trim().replace(/^\[(documento|imagem)\]\s*/, "");
    const nota = `arquivo já enviado${nome ? `: ${nome}` : ""}`;
    const antes = r.at(-1);
    if (antes?.de === "ia") r[r.length - 1] = { ...antes, nota: [antes.nota, nota].filter(Boolean).join("; ") };
    else r.push({ ...f, texto: "", nota });
  }
  return r;
}

async function atenderConversa(
  db: Db,
  deps: DepsAtendente,
  pendentes: Pendente[],
  agora: Date,
  ritmo?: RitmoDaVez,
): Promise<"respondidas" | "puladas" | "erros"> {
  const ultima = pendentes.at(-1)!;
  // "pega" as mensagens (se duas rodadas se cruzarem, só uma responde)
  const pegas = await db
    .insert(respostasIa)
    .values(
      pendentes.map((p) => ({
        mensagemId: p.id,
        clinicaId: p.clinicaId,
        conversaId: p.conversaId,
        status: "processando" as const,
      })),
    )
    .onConflictDoNothing({ target: respostasIa.mensagemId })
    .returning({ mensagemId: respostasIa.mensagemId });
  if (!pegas.some((p) => p.mensagemId === ultima.id)) return "puladas";

  const marcar = async (
    status: "respondida" | "pulada" | "erro",
    campos: {
      motivo?: string;
      resposta?: string;
      modelo?: string;
      custo?: number;
      entrada?: number;
      saida?: number;
      respostaMensagemId?: string | null;
    } = {},
  ) => {
    await db
      .update(respostasIa)
      .set({
        status,
        motivo: campos.motivo ?? null,
        resposta: campos.resposta ?? null,
        modelo: campos.modelo ?? null,
        custoMicrodolares: campos.custo ?? 0,
        tokensEntrada: campos.entrada ?? 0,
        tokensSaida: campos.saida ?? 0,
        respostaMensagemId: campos.respostaMensagemId ?? null,
      })
      .where(eq(respostasIa.mensagemId, ultima.id));
    const outras = pendentes.slice(0, -1).map((p) => p.id);
    if (outras.length) {
      await db
        .update(respostasIa)
        .set({
          status: status === "respondida" ? "agrupada" : status,
          motivo: campos.motivo ?? null,
        })
        .where(inArray(respostasIa.mensagemId, outras));
    }
  };
  const pular = async (motivo: string) => {
    anotarPulo(motivo);
    await marcar("pulada", { motivo });
    return "puladas" as const;
  };

  const [l] = await db
    .select({
      c: clinicas,
      ia: clinicaIa,
      w: clinicaWhatsapp,
      regras: clinicaRegras,
      contato: contatos,
      cv: conversas,
    })
    .from(conversas)
    .innerJoin(clinicas, eq(clinicas.id, conversas.clinicaId))
    .innerJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id))
    .innerJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .leftJoin(clinicaRegras, eq(clinicaRegras.clinicaId, clinicas.id))
    .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
    .where(eq(conversas.id, ultima.conversaId));
  if (!l) return pular("conversa não encontrada");

  // grupos (09/12/2026): nenhum (padrão), todos ou só os escolhidos. 10/12/2026: o grupo com a IA ligada
  // nele responde mesmo com o modo IA do cliente desligado; o PRIVADO continua exigindo o modo IA.
  const ehGrupo = l.contato.telefone.endsWith("@g.us");
  if (l.ia.modoResposta !== "ia" && !ehGrupo) return pular("o cliente não está no modo IA");
  if (l.c.excluidaEm) return pular("cliente na lixeira");
  if (l.c.status === "pausada") return pular("cliente pausado");
  if (!whatsappPronto(l.w))
    return pular("o cliente não tem WhatsApp conectado");
  {
    const { grupoLiberado, lerGrupos } = await import("./quem-responde");
    const cfgGrupos = await lerGrupos(db, l.c.id);
    if (ehGrupo && !grupoLiberado(cfgGrupos, l.contato.telefone))
      return pular("grupo: a IA não responde neste grupo");
    // modo "testar só nos grupos": no privado ninguém recebe resposta
    if (!ehGrupo && cfgGrupos.soGrupos)
      return pular("modo teste: a IA está respondendo só nos grupos liberados");
  }
  if (!l.contato.iaLigada) return pular("resposta desligada para este contato");
  if (
    (l.regras?.numerosIgnorados ?? []).some((n) =>
      mesmoNumero(n, l.contato.telefone),
    )
  )
    return pular("número na lista de ignorados");
  if (
    !ehGrupo &&
    l.ia.numerosIa.length &&
    !l.ia.numerosIa.some((n) => mesmoNumero(n, l.contato.telefone))
  ) {
    return pular("fora da lista de números que a IA responde");
  }
  if (!(await iaAtendeAgora(db, l.c.id, l.regras, agora)))
    return pular("fora do horário de atendimento");
  // humano assumiu: alguém da empresa respondeu pelo celular (a IA volta depois de 1h30 sem humano falar, com o código no
  // grupo de alertas ou pelo botão em Conversas)
  if (l.cv.iaPausadaAte && l.cv.iaPausadaAte > agora) {
    return pular(
      `pausa humana: alguém da empresa assumiu a conversa (a IA volta às ${l.cv.iaPausadaAte.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })})`,
    );
  }
  if (!modeloDaTabela(l.ia.modelo)) return pular("modelo da IA não escolhido");
  if (
    l.ia.limiteMensalCentavos > 0 &&
    l.ia.gastoMesCentavos >= l.ia.limiteMensalCentavos
  ) {
    await db
      .update(clinicaIa)
      .set({ modoResposta: "desligado", ligada: false })
      .where(eq(clinicaIa.clinicaId, l.c.id));
    await registrarAuditoria(db, {
      adminId: null,
      acao: "ia.limite",
      alvo: l.c.id,
      depois: { limite: l.ia.limiteMensalCentavos },
      sucesso: true,
    });
    return pular("limite de gasto do mês atingido: a IA foi desligada");
  }
  // limite do plano (04/12/2026): acabou → o recado UMA vez e a conversa fica para a equipe até amanhã
  const { conferirLimite, frasesDoMotivo, registrarLimite } = await import(
    "./limites-plano"
  );
  const limite = await conferirLimite(db, l.c.id, l.contato.id, agora);
  if (limite) {
    if (!limite.recadoJaFoi) {
      await registrarLimite(
        db,
        { clinicaId: l.c.id, conversaId: ultima.conversaId },
        limite,
      );
      await db.insert(enviosIa).values(
        planoPadrao(
          limite.recado,
          ultima.criadaEm,
          l.ia.esperaSegundos,
          deps.agora(),
        ).map((p) => ({
          clinicaId: l.c.id,
          conversaId: ultima.conversaId,
          mensagemId: ultima.id,
          ordem: p.ordem,
          texto: p.texto,
          iniciarEm: p.iniciarEm,
          digitarMs: p.digitarMs,
        })),
      );
    }
    return pular(
      `limite do plano ${limite.plano}: ${frasesDoMotivo(limite.motivo, limite.usados, limite.limite)} ${limite.recadoJaFoi ? "O recado já foi; a conversa está com a equipe." : "Mandei o recado e a conversa ficou para a equipe."}`,
    );
  }
  const chave = await deps.chave(db);
  if (!chave)
    return pular("falta a chave da Anthropic em Configurações → APIs");

  try {
    // as últimas 30 mensagens da conversa: contato → "user", IA/equipe → "assistant". Respostas
    // automáticas que NÃO foram dadas pela IA do painel (a mensagem fixa antiga do n8n) ficam de fora.
    const feitas = await db
      .select({ r: respostasIa.resposta, m: respostasIa.motivo })
      .from(respostasIa)
      .where(and(eq(respostasIa.conversaId, ultima.conversaId), eq(respostasIa.status, "respondida")));
    const daIa = new Set(
      (
        await db
          .select({ r: respostasIa.resposta })
          .from(respostasIa)
          .where(
            and(
              eq(respostasIa.conversaId, ultima.conversaId),
              eq(respostasIa.status, "respondida"),
            ),
          )
      ).map((x) => (x.r ?? "").trim()),
    );
    // os arquivos que ela mandou (28/12/2026): ficam na conversa como "[documento] Nome" e sumiam do histórico;
    // a IA dizia "já te mando" depois de já ter mandado
    const arquivosDaIa = new Set<string>();
    // as partes que o carteiro mandou (modo realista) também são falas dela
    for (const e of await db
      .select({ t: enviosIa.texto, arquivo: enviosIa.arquivoBaseId })
      .from(enviosIa)
      .where(
        and(
          eq(enviosIa.conversaId, ultima.conversaId),
          eq(enviosIa.status, "enviada"),
        ),
      )) {
      if (e.arquivo) for (const t of [`[documento] ${e.t.trim()}`, `[imagem] ${e.t.trim()}`, "[documento]"]) arquivosDaIa.add(t);
      else daIa.add(e.t.trim());
    }
    // os follow-ups da IA (25/11/2026) também são falas dela
    for (const f of await db
      .select({ t: followupsIa.texto })
      .from(followupsIa)
      .where(
        and(
          eq(followupsIa.conversaId, ultima.conversaId),
          eq(followupsIa.status, "enviado"),
        ),
      )) {
      if (f.t) daIa.add(f.t.trim());
    }
    // o histórico vai até AGORA (no realista, partes da IA podem ter saído depois de o contato
    // escrever de novo); as mensagens que estão sendo respondidas entram no fim, juntas, como a "nova"
    const ids = new Set(pendentes.map((p) => p.id));
    const ultimas = (
      await db
        .select({
          id: mensagens.id,
          origem: mensagens.origem,
          direcao: mensagens.direcao,
          texto: mensagens.texto,
          criadaEm: mensagens.criadaEm,
          autorNome: mensagens.autorNome,
        })
        .from(mensagens)
        .where(
          and(
            eq(mensagens.conversaId, ultima.conversaId),
            lte(mensagens.criadaEm, agora),
          ),
        )
        .orderBy(desc(mensagens.criadaEm))
        .limit(40 + ids.size)
    )
      .filter(
        (m) =>
          !(
            m.direcao === "saida" &&
            m.origem === "ia" &&
            !daIa.has(m.texto.trim()) &&
            !arquivosDaIa.has(m.texto.trim())
          ) &&
          // a mensagem de ausência do celular não é fala da IA nem da equipe (21/12/2026)
          !(m.origem === "humano" && m.autorNome === AUTOR_AUTOMATICA),
      )
      .reverse();
    const novas = ultimas.filter((m) => ids.has(m.id));
    const falas: FalaSimulada[] = juntarArquivos(ultimas
      .filter((m) => !ids.has(m.id))
      .slice(-30)
      .map((m): FalaSimulada => ({
        de: m.origem === "paciente" ? "cliente" : "ia",
        texto: m.texto,
        em: m.criadaEm.toISOString(),
      })), arquivosDaIa);
    // a nota do que ela fez (marcou…) vai na última parte da resposta em que fez (05/12/2026)
    for (const f of feitas) {
      if (!f.m?.startsWith(PREFIXO_NOTA) || !f.r) continue;
      for (let i = falas.length - 1; i >= 0; i--) {
        if (falas[i].de === "ia" && falas[i].texto.trim() && f.r.includes(falas[i].texto.trim())) {
          falas[i] = { ...falas[i], nota: [f.m.slice(PREFIXO_NOTA.length), falas[i].nota].filter(Boolean).join("; ") };
          break;
        }
      }
    }
    const nova = {
      de: "cliente" as const,
      texto: (novas.length ? novas : ultimas.slice(-1))
        .map((m) => m.texto)
        .join("\n"),
      em: "",
    };
    // outro dia, depois de horas de silêncio = conversa nova; o assunto antigo não entra como fala (01/01/2027)
    const daConversa = separarConversaNova(falas, { texto: nova.texto, em: (novas[0] ?? ultima).criadaEm }, l.ia.agendaFuso);
    // quebrar em partes ou não: só o Ritmo das respostas (o nicho "Mensagens picotadas" saiu em 11/12/2026)
    const realista = l.ia.ritmoModo === "realista";
    let sistema = await montarSistema(db, l.c.id, l.ia.prompt, agora);
    // quem é a pessoa (10/12/2026): nome que o sistema já sabe e se já é cliente; a IA não pergunta de novo
    {
      const { blocoDoContato, fichaDoContato } = await import("./ficha-contato");
      const ficha = blocoDoContato(await fichaDoContato(db, l.c.id, l.contato.id, ultima.conversaId, agora), l.ia.agendaFuso);
      sistema = [...(typeof sistema === "string" ? [sistema] : sistema), ficha];
    }
    // horários que o contato já tem (03/12/2026): a IA pode remarcar ou cancelar
    if (l.ia.agendaLigada) {
      const { blocoHorariosDoContato, horariosDoContato } =
        await import("./agenda-contato");
      // 03/12/2026: se a clínica mudou ou apagou o horário direto no Google, o registro acompanha antes
      await (await import("./agenda-cliente"))
        .conferirHorariosNoGoogle(db, l.c.id, l.contato.id, agora)
        .catch(() => {});
      const bloco = blocoHorariosDoContato(
        await horariosDoContato(db, l.c.id, l.contato.id, agora),
        l.ia.agendaFuso,
        !!(await contaAgendaDoCliente(db, l.c.id)),
      );
      if (bloco)
        sistema = [
          ...(typeof sistema === "string" ? [sistema] : sistema),
          bloco,
        ];
    }
    // já passou para a equipe (05/12/2026): segue atendendo, sem repetir o aviso, até alguém responder
    if (await aguardandoEquipe(db, ultima.conversaId, agora))
      sistema = [...(typeof sistema === "string" ? [sistema] : sistema), BLOCO_AGUARDANDO_EQUIPE];
    // realista: a IA marca onde quebrar a resposta. Vai antes da data e da agenda (que mudam a cada resposta)
    if (realista) {
      const blocos = typeof sistema === "string" ? [sistema] : [...sistema];
      const i = blocos.findIndex((b) => b.startsWith(ROTULO_AGORA));
      blocos.splice(i < 0 ? blocos.length : i, 0, BLOCO_PARTES);
      sistema = blocos;
    }
    // conversa ao vivo (11/12/2026): ler tudo, não perguntar o que a pessoa já disse
    {
      const { BLOCO_CONVERSA_VIVA } = await import("./sinais-ia");
      const { comBlocoFixo } = await import("./simulador");
      sistema = comBlocoFixo(sistema, BLOCO_CONVERSA_VIVA);
    }
    // agenda real (04/12/2026): a IA marca de verdade pelas ferramentas e só confirma depois
    const { ferramentasDaAgenda } = await import("./agenda-ferramentas");
    // reservas de mesa (18/12/2026): a IA confere a lotação e reserva de verdade antes de confirmar
    const { blocoReservasDaPessoa, ferramentasDeReserva, juntarFerramentas } = await import("./reservas-ferramentas");
    {
      const minhas = await blocoReservasDaPessoa(db, l.c.id, { contatoId: l.contato.id, conversaId: ultima.conversaId, telefone: l.contato.telefone, agora });
      if (minhas) sistema = [...(typeof sistema === "string" ? [sistema] : sistema), minhas];
    }
    const ferramentas = juntarFerramentas(
      await ferramentasDaAgenda(db, l.c.id, {
        contatoId: l.contato.id,
        conversaId: ultima.conversaId,
        nome: l.contato.nome ?? l.contato.telefone,
        telefone: l.contato.telefone,
        agora,
        criar: deps.criarEvento,
        google: deps.googleAgenda,
        ler: deps.lerAgenda,
      }),
      await ferramentasDeReserva(db, l.c.id, { contatoId: l.contato.id, conversaId: ultima.conversaId, telefone: l.contato.telefone, agora }),
    );
    // "digitando…" enquanto a IA pensa (11/12/2026): o contato já vê alguém escrevendo, como uma pessoa
    const pararDigitando = await digitandoEnquantoPensa(db, deps, l.w, l.contato.telefone, ultima.id);
    const conversa = await conversarIa(
      deps.claude(chave),
      montarPedidoIa(l.ia.modelo, sistema, marcarDias(daConversa, agora, l.ia.agendaFuso), nova.texto),
      ferramentas,
    ).finally(pararDigitando);
    const r = conversa.r;
    if (r.stop_reason === "refusal")
      return pular(
        "a IA se recusou a responder (filtro de segurança da Anthropic)",
      );
    // a marca escondida (horário combinado, pediu uma pessoa) sai do texto ANTES de mandar ao contato
    const {
      texto: comPartes,
      agendamento,
      remarcado,
      cancelado,
      equipe,
      arquivos,
    } = extrairSinais(conversa.texto, true);
    // arquivos que a IA pediu para mandar (18/12/2026): só os liberados na base deste cliente
    const paraMandar = arquivos.length
      ? await (async () => {
          const { acharArquivoPeloNome, arquivosEnviaveis } = await import("./ia-contexto");
          const lista = await arquivosEnviaveis(db, l.c.id);
          return arquivos
            .map((n) => acharArquivoPeloNome(lista, n))
            .filter((a): a is { id: string; nome: string } => !!a);
        })()
      : [];
    const cfg = lerRitmo(l.ia.ritmo);
    const partes = realista
      ? dividirResposta(comPartes, cfg.maxPartes)
      : [
          comPartes
            .split(MARCA_PARTE)
            .map((p) => p.trim())
            .filter(Boolean)
            .join("\n\n"),
        ].filter(Boolean);
    const texto = partes.join("\n\n");
    if (!texto && !paraMandar.length) return pular("a IA não escreveu nada");

    // a resposta vira a fila de envios: o carteiro manda cada parte com o "digitando" do tamanho dela
    const ultimaDoContato = ritmo?.pendente.criadaEm ?? ultima.criadaEm;
    const plano = realista
      ? planoRealista(
          partes,
          ritmo?.rapido ? cfg.rapido : cfg.normal,
          cfg.pausaEntrePartesSeg,
          ultimaDoContato,
          deps.agora(),
        )
      : planoPadrao(texto, ultimaDoContato, l.ia.esperaSegundos, deps.agora());
    const linhas: (typeof enviosIa.$inferInsert)[] = (texto ? plano : []).map((p) => ({
      clinicaId: l.c.id,
      conversaId: ultima.conversaId,
      mensagemId: ultima.id,
      ordem: p.ordem,
      texto: p.texto,
      iniciarEm: p.iniciarEm,
      digitarMs: p.digitarMs,
    }));
    // o arquivo sai DEPOIS do texto (o carteiro respeita a ordem): "Segue o cardápio" e o PDF
    const ultimaParte = linhas.at(-1);
    paraMandar.forEach((a, i) =>
      linhas.push({
        clinicaId: l.c.id,
        conversaId: ultima.conversaId,
        mensagemId: ultima.id,
        ordem: (ultimaParte?.ordem ?? 0) + 1 + i,
        texto: a.nome,
        iniciarEm: ultimaParte?.iniciarEm ?? new Date(deps.agora().getTime() + 1500),
        digitarMs: 0,
        arquivoBaseId: a.id,
      }),
    );
    if (linhas.length) await db.insert(enviosIa).values(linhas);

    // custo: exato em milionésimos de dólar; o financeiro (custos_ia) em reais, sem perder centavos
    // custo com o cache (03/12/2026): o que a IA leu do cache também é pago (mais barato) e conta
    // com ferramentas, a resposta pode ter várias idas e voltas: soma todas
    const micro = Math.round(
      conversa.respostas.reduce(
        (t, x) => t + (custoDoUso(l.ia.modelo, x.usage) ?? 0),
        0,
      ) * 1_000_000,
    );
    const entrada = conversa.respostas.reduce((t, x) => t + tokensLidos(x.usage), 0);
    const saida = conversa.respostas.reduce((t, x) => t + tokensEscritos(x.usage), 0);
    await contarCusto(db, l.c.id, micro, {
      tipo: "resposta",
      modelo: r.model,
      entrada,
      saida,
      conversaId: ultima.conversaId,
      contatoId: l.contato.id,
    });

    // memória (05/12/2026): o que ela fez de verdade fica guardado junto da resposta
    const nota = notaDasAcoes(conversa.acoes);
    await marcar("respondida", {
      ...(nota ? { motivo: `${PREFIXO_NOTA}${nota}` } : {}),
      resposta: [texto, ...paraMandar.map((a) => `[arquivo] ${a.nome}`)].filter(Boolean).join("\n\n"),
      modelo: r.model,
      custo: micro,
      entrada,
      saida,
    });
    await registrarSinais(
      db,
      {
        clinicaId: l.c.id,
        conversaId: ultima.conversaId,
        contatoId: l.contato.id,
        // com as ferramentas, marcar/remarcar/cancelar já aconteceu de verdade: a marca antiga é ignorada
        agendamento: ferramentas ? null : agendamento,
        remarcado: ferramentas ? null : remarcado,
        cancelado: ferramentas ? null : cancelado,
        equipe,
        agenda: {
          conta: l.ia.agendaLigada ? await contaAgendaDoCliente(db, l.c.id) : null,
          fuso: l.ia.agendaFuso,
          duracaoMin: l.ia.agendaDuracaoMin,
          contato: l.contato.nome ?? l.contato.telefone,
          telefone: l.contato.telefone,
          empresa: l.c.nome,
          agora: deps.agora(),
        },
      },
      deps.criarEvento,
      deps.googleAgenda,
    );
    return "respondidas";
  } catch (e) {
    await marcar("erro", {
      motivo: (e instanceof Error ? e.message : "erro desconhecido").slice(
        0,
        300,
      ),
    });
    return "erros";
  }
}

/** Grava o que a IA sinalizou: vira evento (relatórios e avisos do grupo) e anda no CRM. Nunca derruba a resposta. */
async function registrarSinais(
  db: Db,
  p: {
    clinicaId: string;
    conversaId: string;
    contatoId: string;
    agendamento: { quando: string; servico: string } | null;
    remarcado?: { quando: string; servico: string } | null;
    cancelado?: string | null;
    equipe: string | null;
    agenda?: {
      /** Onde marcar no Google (null = sem agenda real). */
      conta: ContaAgenda | null;
      /** Fuso do cliente (padrão Brasília). */
      fuso?: string;
      duracaoMin: number;
      contato: string;
      telefone: string;
      empresa?: string;
      agora?: Date;
    };
  },
  criarEvento: CriarEvento = criarEventoGoogle,
  googleAgenda?: GoogleAgenda,
) {
  try {
    // remarcar / cancelar o horário que o contato já tinha (03/12/2026)
    if ((p.remarcado || p.cancelado) && p.agenda) {
      const { cancelarHorario, remarcarHorario } =
        await import("./agenda-contato");
      const ctx = {
        clinicaId: p.clinicaId,
        contatoId: p.contatoId,
        conversaId: p.conversaId,
        conta: p.agenda.conta,
        fuso: p.agenda.fuso,
        duracaoPadrao: p.agenda.duracaoMin,
        nome: p.agenda.contato,
        empresa: p.agenda.empresa ?? "",
        agora: p.agenda.agora ?? new Date(),
      };
      const r = p.remarcado
        ? await remarcarHorario(db, ctx, p.remarcado, googleAgenda)
        : await cancelarHorario(db, ctx, p.cancelado ?? "", googleAgenda);
      if (!r.ok)
        console.error(
          "[agenda da IA] não",
          p.remarcado ? "remarcou" : "cancelou",
          r.motivo,
        );
    }
    if (p.agendamento) {
      // agenda real: data no formato combinado vira evento na agenda do cliente (02/12/2026)
      const inicio = lerInicio(p.agendamento.quando, p.agenda?.fuso);
      const dados: Record<string, unknown> = {
        ...p.agendamento,
        origem: "ia",
        ...(inicio
          ? { quando: quandoLegivel(inicio, p.agenda?.fuso), inicio: inicio.toISOString() }
          : {}),
      };
      if (inicio && p.agenda?.conta) {
        try {
          dados.googleEvento = await criarEvento(
            db,
            p.agenda.conta,
            {
              titulo: `${p.agendamento.servico || "Atendimento"} — ${p.agenda.contato}`,
              inicio,
              // a duração do serviço combinado, se estiver na base da agenda (03/12/2026)
              fim: new Date(
                inicio.getTime() +
                  duracaoDoServico(
                    p.agendamento.servico,
                    (await lerConfigAgenda(db, p.clinicaId)).servicos,
                    p.agenda.duracaoMin,
                  ) *
                    60_000,
              ),
              descricao: `Marcado pela IA da SYN pelo WhatsApp.\nContato: ${p.agenda.contato}\nTelefone: ${p.agenda.telefone}`,
            },
            p.agenda.fuso,
          );
          esquecerAgenda(p.clinicaId);
        } catch (e) {
          dados.erroAgenda = (e instanceof Error ? e.message : "erro").slice(
            0,
            200,
          );
          console.error("[agenda da IA] não criou o evento", dados.erroAgenda);
        }
      }
      // lembrete no WhatsApp X horas antes (03/12/2026; base da agenda → Lembrete)
      if (inicio && p.agenda) {
        const { agendarLembrete } = await import("./agenda-contato");
        dados.lembreteId = await agendarLembrete(db, {
          clinicaId: p.clinicaId,
          conversaId: p.conversaId,
          inicio,
          servico: p.agendamento.servico,
          nome: p.agenda.contato,
          empresa: p.agenda.empresa ?? "",
          agora: p.agenda.agora ?? new Date(),
        });
      }
      await db.insert(eventos).values({
        clinicaId: p.clinicaId,
        conversaId: p.conversaId,
        tipo: "agendamento",
        dados,
      });
      await avancarSozinho(db, p.clinicaId, p.contatoId, "agendado");
    }
    // já esperando a equipe: só avisa de novo se for outro assunto (26/12/2026)
    if (p.equipe && !((await aguardandoEquipe(db, p.conversaId)) && (await jaPassouAssunto(db, p.conversaId, p.equipe)))) {
      // pediu uma pessoa (ou a IA passou), 05/12/2026: a IA NÃO para mais aqui. Ela avisa uma vez que
      // a equipe vai entrar em contato e segue tirando dúvidas; para só quando alguém da empresa
      // responder pelo celular (humano assumiu). Antes pausava na hora e cortava a própria resposta.
      await db.insert(eventos).values({
        clinicaId: p.clinicaId,
        conversaId: p.conversaId,
        tipo: "transferencia",
        dados: { motivo: p.equipe, origem: "ia" },
      });
    }
  } catch (e) {
    console.error("[sinais da IA]", e instanceof Error ? e.message : e);
  }
}

/** Este assunto já foi para a equipe nas últimas 24 h? Depois de 5 pedidos na conversa, não avisa mais (sem enxurrada). */
async function jaPassouAssunto(db: Db, conversaId: string, situacao: string) {
  const l = await db
    .select({ dados: eventos.dados })
    .from(eventos)
    .where(and(eq(eventos.conversaId, conversaId), eq(eventos.tipo, "transferencia"), gt(eventos.criadoEm, new Date(Date.now() - 24 * 3600_000))));
  return l.length >= 5 || l.some((e) => mesmoAssunto((e.dados as { motivo?: string }).motivo ?? "", situacao));
}

/**
 * A IA já passou esta conversa para a equipe e ninguém da empresa respondeu ainda? (05/12/2026)
 * Vale por 24 h: depois disso, se a pessoa pedir de novo, a IA avisa a equipe de novo.
 */
export async function aguardandoEquipe(db: Db, conversaId: string, agora = new Date()): Promise<boolean> {
  const [t] = await db
    .select({ em: eventos.criadoEm })
    .from(eventos)
    .where(and(eq(eventos.conversaId, conversaId), eq(eventos.tipo, "transferencia")))
    .orderBy(desc(eventos.criadoEm))
    .limit(1);
  if (!t || agora.getTime() - t.em.getTime() > 24 * 3600_000) return false;
  const [h] = await db
    .select({ id: mensagens.id })
    .from(mensagens)
    .where(and(eq(mensagens.conversaId, conversaId), eq(mensagens.origem, "humano"), gt(mensagens.criadaEm, t.em), sql`coalesce(${mensagens.autorNome}, '') <> ${AUTOR_AUTOMATICA}`))
    .limit(1);
  return !h;
}
