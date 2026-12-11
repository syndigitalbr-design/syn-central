import { whatsappPronto } from "./whatsapp/provedor";
import { and, asc, eq, gt, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import {
  clinicaIa,
  clinicaRegras,
  clinicas,
  clinicaWhatsapp,
  contatos,
  conversas,
  followupsIa,
  mensagens,
} from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { extrairSinais } from "./sinais-ia";
import {
  contarCusto,
  dentroDoHorario,
  type DepsAtendente,
} from "./ia-atendente";
import { anotarEnvioDaIa } from "./envios-ia";
import { montarSistema } from "./ia-contexto";
import {
  custoDoUso,
  modeloDaTabela,
  tokensEscritos,
  tokensLidos,
} from "./ia-modelos";
import { mesmoNumero } from "./numero-clinica";
import { montarPedidoIa, type FalaSimulada } from "./simulador";

/**
 * FOLLOW-UP COM IA DOS CLIENTES (25/11/2026). Opção de cada cliente (aba Base de dados): quando o
 * contato para de responder, a IA manda uma mensagem curta retomando a conversa, depois de X horas,
 * no máximo N vezes seguidas (zera quando o contato responde). Só para clientes no modo IA e com
 * as mesmas regras do atendente (horário, pausa humana, contato com resposta desligada, números,
 * limite de gasto, nunca em grupo). Cada follow-up fica em `followups_ia`.
 */
export const FOLLOWUP_HORAS_MIN = 1;
export const FOLLOWUP_HORAS_MAX = 168;
export const FOLLOWUP_MAX = 5;
/** Só olha conversas com mensagem nos últimos 10 dias. */
const JANELA_DIAS = 10;

const INSTRUCAO_BASE = (horas: number) =>
  `Follow-up: o contato parou de responder há cerca de ${horas} ${horas === 1 ? "hora" : "horas"}. Escreva UMA mensagem curta e natural retomando a conversa de onde parou, sem repetir a sua última mensagem e sem pressionar. Termine com uma pergunta simples. Se a conversa já terminou de forma natural (o contato agradeceu, se despediu ou já resolveu), responda exatamente: [SEM FOLLOW-UP]`;
const SEM = "[SEM FOLLOW-UP]";

export async function rodarFollowups(
  db: Db,
  deps: DepsAtendente,
): Promise<{ enviados: number; pulados: number }> {
  const agora = deps.agora();
  const ligados = await db
    .select({
      clinicaId: clinicaIa.clinicaId,
      horas: clinicaIa.followupHoras,
      max: clinicaIa.followupMax,
    })
    .from(clinicaIa)
    .where(
      and(eq(clinicaIa.followupLigado, true), eq(clinicaIa.modoResposta, "ia")),
    );
  if (!ligados.length) return { enviados: 0, pulados: 0 };
  const config = new Map(ligados.map((l) => [l.clinicaId, l]));

  // mensagens recentes desses clientes, para achar conversas paradas
  const msgs = await db
    .select({
      conversaId: mensagens.conversaId,
      clinicaId: mensagens.clinicaId,
      direcao: mensagens.direcao,
      origem: mensagens.origem,
      criadaEm: mensagens.criadaEm,
    })
    .from(mensagens)
    .where(
      and(
        inArray(mensagens.clinicaId, [...config.keys()]),
        gt(
          mensagens.criadaEm,
          new Date(agora.getTime() - JANELA_DIAS * 86_400_000),
        ),
      ),
    )
    .orderBy(asc(mensagens.criadaEm));
  const porConversa = new Map<
    string,
    {
      clinicaId: string;
      ultima: (typeof msgs)[number];
      ultimaEntrada: Date | null;
    }
  >();
  for (const m of msgs) {
    const c = porConversa.get(m.conversaId) ?? {
      clinicaId: m.clinicaId!,
      ultima: m,
      ultimaEntrada: null,
    };
    c.ultima = m;
    if (m.direcao === "entrada") c.ultimaEntrada = m.criadaEm;
    porConversa.set(m.conversaId, c);
  }

  let enviados = 0;
  let pulados = 0;
  for (const [conversaId, c] of porConversa) {
    const cfg = config.get(c.clinicaId)!;
    // a última mensagem é da IA (não de alguém da empresa), o contato já falou alguma vez, e passou o tempo
    if (
      c.ultima.direcao !== "saida" ||
      c.ultima.origem !== "ia" ||
      !c.ultimaEntrada
    )
      continue;
    if (agora.getTime() - c.ultima.criadaEm.getTime() < cfg.horas * 3_600_000)
      continue;
    const feitos = await db
      .select({ id: followupsIa.id })
      .from(followupsIa)
      .where(
        and(
          eq(followupsIa.conversaId, conversaId),
          gt(followupsIa.criadoEm, c.ultimaEntrada),
        ),
      );
    if (feitos.length >= cfg.max) continue;
    const r = await mandarFollowup(db, deps, conversaId, cfg.horas, agora);
    if (r === "enviado") enviados++;
    else pulados++;
  }
  if (enviados) avisarTelaMudou();
  return { enviados, pulados };
}

async function mandarFollowup(
  db: Db,
  deps: DepsAtendente,
  conversaId: string,
  horas: number,
  agora: Date,
): Promise<"enviado" | "pulado"> {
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
    .where(eq(conversas.id, conversaId));
  if (!l) return "pulado";
  // mesmas regras do atendente
  if (l.c.excluidaEm || l.c.status === "pausada") return "pulado";
  if (!whatsappPronto(l.w)) return "pulado";
  if (l.contato.telefone.endsWith("@g.us") || !l.contato.iaLigada)
    return "pulado";
  if (
    (l.regras?.numerosIgnorados ?? []).some((n) =>
      mesmoNumero(n, l.contato.telefone),
    )
  )
    return "pulado";
  if (
    l.ia.numerosIa.length &&
    !l.ia.numerosIa.some((n) => mesmoNumero(n, l.contato.telefone))
  )
    return "pulado";
  if (
    !l.regras?.responderForaHorario &&
    !dentroDoHorario(l.regras?.horarios ?? {}, agora)
  )
    return "pulado";
  if (l.cv.iaPausadaAte && l.cv.iaPausadaAte > agora) return "pulado";
  if (!modeloDaTabela(l.ia.modelo)) return "pulado";
  if (
    l.ia.limiteMensalCentavos > 0 &&
    l.ia.gastoMesCentavos >= l.ia.limiteMensalCentavos
  )
    return "pulado";
  const chave = await deps.chave(db);
  if (!chave) return "pulado";

  // trava: grava antes de chamar a IA (se duas rodadas se cruzarem, só uma manda)
  const [trava] = await db
    .insert(followupsIa)
    .values({
      conversaId,
      clinicaId: l.c.id,
      status: "processando",
      criadoEm: agora,
    })
    .onConflictDoNothing()
    .returning({ id: followupsIa.id });
  if (!trava) return "pulado";
  const fechar = (campos: Partial<typeof followupsIa.$inferInsert>) =>
    db.update(followupsIa).set(campos).where(eq(followupsIa.id, trava.id));

  // janela de 24 h (etapa 5): cliente na Meta e o contato não escreve há mais de 24 h → só modelo
  if (l.w.conexao === "meta") {
    const { dentroDaJanela, modeloAprovado } =
      await import("./whatsapp/meta-modelos");
    if (!(await dentroDaJanela(db, conversaId, agora))) {
      const modelo = await modeloAprovado(db, l.c.id, "followup");
      if (!modelo) {
        await fechar({
          status: "pulado",
          motivo: "fora das 24 h da Meta e sem modelo aprovado de follow-up",
        });
        return "pulado";
      }
      try {
        const { provedorDoCliente } = await import("./whatsapp/provedor");
        const primeiro =
          (l.contato.nome ?? "").trim().split(/\s+/)[0] || "tudo bem";
        const texto = `[modelo ${modelo.nome}]`;
        const idWhats = await (
          await provedorDoCliente(db, l.w, deps.evo)
        ).enviarModelo(l.contato.telefone, {
          nome: modelo.nome,
          idioma: modelo.idioma,
          variaveis: [primeiro, l.c.nome],
        });
        const [enviada] = await db
          .insert(mensagens)
          .values({
            clinicaId: l.c.id,
            conversaId,
            modelo: modelo.nome,
            direcao: "saida",
            origem: "ia",
            texto,
            whatsappId: idWhats,
            criadaEm: deps.agora(),
          })
          .onConflictDoUpdate({
            target: mensagens.whatsappId,
            set: { origem: "ia" },
          })
          .returning({ id: mensagens.id });
        await fechar({
          status: "enviado",
          texto,
          mensagemId: enviada?.id ?? null,
          custoMicrodolares: 0,
        });
        return "enviado";
      } catch (e) {
        await fechar({
          status: "pulado",
          motivo: (e instanceof Error ? e.message : "erro").slice(0, 300),
        });
        return "pulado";
      }
    }
  }

  try {
    const ultimas = (
      await db
        .select({
          origem: mensagens.origem,
          texto: mensagens.texto,
          criadaEm: mensagens.criadaEm,
        })
        .from(mensagens)
        .where(eq(mensagens.conversaId, conversaId))
        .orderBy(asc(mensagens.criadaEm))
    ).slice(-30);
    const falas: FalaSimulada[] = ultimas.map((m) => ({
      de: m.origem === "paciente" ? "cliente" : "ia",
      texto: m.texto,
      em: m.criadaEm.toISOString(),
    }));
    const base = await montarSistema(db, l.c.id, l.ia.prompt, deps.agora());
    // quem é a pessoa (10/12/2026): o follow-up também chama pelo nome certo e sabe se já é cliente
    const { blocoDoContato, fichaDoContato } = await import("./ficha-contato");
    const ficha = blocoDoContato(await fichaDoContato(db, l.c.id, l.contato.id, conversaId, deps.agora()));
    const extra = [
      ficha,
      INSTRUCAO_BASE(horas),
      l.ia.followupInstrucao.trim()
        ? `Como fazer o follow-up (pedido do cliente): ${l.ia.followupInstrucao.trim()}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    const sistema =
      typeof base === "string"
        ? [extra, base].filter((t) => t.trim())
        : [extra, ...base];
    // a "mensagem nova" é um aviso interno (não é do contato): pede o follow-up agora
    const r = await deps
      .claude(chave)
      .beta.messages.create(
        montarPedidoIa(
          l.ia.modelo,
          sistema,
          falas,
          "(aviso interno do sistema, não é do contato: escreva agora a mensagem de follow-up)",
        ),
      );
    const { texto } = extrairSinais(
      r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""),
    );
    const micro = Math.round(
      (custoDoUso(l.ia.modelo, r.usage) ?? 0) * 1_000_000,
    );
    await contarCusto(db, l.c.id, micro, {
      tipo: "followup",
      modelo: l.ia.modelo,
      entrada: tokensLidos(r.usage),
      saida: tokensEscritos(r.usage),
      conversaId,
      contatoId: l.contato.id,
    });
    if (r.stop_reason === "refusal" || !texto || texto.includes(SEM)) {
      await fechar({
        status: "pulado",
        motivo: texto.includes(SEM)
          ? "a conversa já tinha terminado"
          : "a IA não escreveu nada",
        custoMicrodolares: micro,
      });
      return "pulado";
    }
    const atraso = Math.min(5_000, 1_500 + texto.length * 25);
    anotarEnvioDaIa(conversaId, texto);
    // porta única (03/12/2026): Evolution ou API oficial da Meta, conforme o cliente
    const { provedorDoCliente } = await import("./whatsapp/provedor");
    const idWhats = await (
      await provedorDoCliente(db, l.w, deps.evo)
    ).enviarTexto(l.contato.telefone, texto, { digitarMs: atraso });
    const [enviada] = await db
      .insert(mensagens)
      .values({
        clinicaId: l.c.id,
        conversaId,
        direcao: "saida",
        origem: "ia",
        texto,
        whatsappId: idWhats,
        criadaEm: deps.agora(),
      })
      .onConflictDoUpdate({
        target: mensagens.whatsappId,
        set: { origem: "ia" },
      })
      .returning({ id: mensagens.id });
    await fechar({
      status: "enviado",
      texto,
      mensagemId: enviada?.id ?? null,
      custoMicrodolares: micro,
    });
    return "enviado";
  } catch (e) {
    await fechar({
      status: "erro",
      motivo: (e instanceof Error ? e.message : "erro").slice(0, 300),
    });
    return "pulado";
  }
}

export async function salvarFollowup(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  d: { ligado: boolean; horas: number; maximo: number; instrucao: string },
) {
  if (
    !Number.isInteger(d.horas) ||
    d.horas < FOLLOWUP_HORAS_MIN ||
    d.horas > FOLLOWUP_HORAS_MAX
  )
    throw new Error(
      `Espera de ${FOLLOWUP_HORAS_MIN} a ${FOLLOWUP_HORAS_MAX} horas.`,
    );
  if (!Number.isInteger(d.maximo) || d.maximo < 1 || d.maximo > FOLLOWUP_MAX)
    throw new Error(`No máximo de 1 a ${FOLLOWUP_MAX} vezes.`);
  if (d.instrucao.length > 2000)
    throw new Error("Instrução longa demais (máx. 2.000 letras).");
  await db
    .update(clinicaIa)
    .set({
      followupLigado: d.ligado,
      followupHoras: d.horas,
      followupMax: d.maximo,
      followupInstrucao: d.instrucao.trim(),
    })
    .where(eq(clinicaIa.clinicaId, clinicaId));
  const { registrarAuditoria } = await import("./auditoria");
  await registrarAuditoria(db, {
    adminId,
    acao: "ia.followup",
    alvo: clinicaId,
    depois: { ligado: d.ligado, horas: d.horas, maximo: d.maximo },
    sucesso: true,
  });
  avisarTelaMudou();
}

/** Quantos follow-ups foram enviados nos últimos 30 dias e quantos contatos responderam depois. */
export async function resumoFollowups(
  db: Db,
  clinicaId: string,
  agora = new Date(),
) {
  const desde = new Date(agora.getTime() - 30 * 86_400_000);
  const enviados = await db
    .select({
      conversaId: followupsIa.conversaId,
      criadoEm: followupsIa.criadoEm,
    })
    .from(followupsIa)
    .where(
      and(
        eq(followupsIa.clinicaId, clinicaId),
        eq(followupsIa.status, "enviado"),
        gt(followupsIa.criadoEm, desde),
      ),
    );
  let responderam = 0;
  for (const f of enviados) {
    const [m] = await db
      .select({ id: mensagens.id })
      .from(mensagens)
      .where(
        and(
          eq(mensagens.conversaId, f.conversaId),
          eq(mensagens.direcao, "entrada"),
          gt(mensagens.criadaEm, f.criadoEm),
        ),
      )
      .limit(1);
    if (m) responderam++;
  }
  return { enviados: enviados.length, responderam };
}
