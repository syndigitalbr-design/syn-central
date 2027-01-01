import { whatsappPronto } from "./whatsapp/provedor";
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import type { Db } from "@/db";
import {
  baseArquivos,
  clinicaIa,
  clinicaWhatsapp,
  contatos,
  conversas,
  enviosIa,
  mensagens,
  respostasIa,
} from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { anotarEnvioDaIa } from "./envios-ia";
import type { Evolution } from "./integracoes/evolution";

/**
 * CARTEIRO DA IA (02/12/2026; desenho em docs/superpowers/specs/2026-12-02-ritmo-ia-design.md).
 * Manda as partes da fila `envios_ia` na hora certa, com o "digitando" do tamanho de cada uma. Uma
 * parte por vez em cada conversa; as conversas andam em paralelo, sem uma travar a outra. Antes de
 * cada parte confere se a IA ainda pode falar ali; se não, cancela o resto daquela resposta.
 */
export type DepsCarteiro = { evo: () => Promise<Evolution>; agora: () => Date };

/** Partes "enviando" há muito tempo (o painel caiu no meio): vira erro, para não mandar duas vezes. */
const FOLGA_TRAVADA_MS = 2 * 60_000;

/** Conversas com parte sendo mandada agora neste processo (a trava de verdade é o status no banco). */
const emAndamento = new Set<string>();

export async function rodarCarteiro(
  db: Db,
  deps: DepsCarteiro,
  esperar = false,
): Promise<number> {
  const agora = deps.agora();
  await db
    .update(enviosIa)
    .set({ status: "erro", motivo: "o painel reiniciou no meio do envio" })
    .where(
      and(
        eq(enviosIa.status, "enviando"),
        sql`${enviosIa.iniciarEm} + (${enviosIa.digitarMs} * interval '1 millisecond') < ${new Date(agora.getTime() - FOLGA_TRAVADA_MS)}`,
      ),
    );

  const vencidas = await db
    .select()
    .from(enviosIa)
    .where(and(eq(enviosIa.status, "pendente"), lte(enviosIa.iniciarEm, agora)))
    .orderBy(asc(enviosIa.iniciarEm), asc(enviosIa.ordem))
    .limit(200);
  const primeiraDe = new Map<string, (typeof vencidas)[number]>();
  for (const v of vencidas)
    if (!primeiraDe.has(v.conversaId)) primeiraDe.set(v.conversaId, v);

  const envios: Promise<void>[] = [];
  for (const [conversaId, parte] of primeiraDe) {
    if (emAndamento.has(conversaId)) continue;
    // a anterior desta mesma resposta ainda não saiu? espera (nunca fora de ordem)
    const [antes] = await db
      .select({ id: enviosIa.id })
      .from(enviosIa)
      .where(
        and(
          eq(enviosIa.conversaId, conversaId),
          inArray(enviosIa.status, ["pendente", "enviando"]),
          sql`${enviosIa.ordem} < ${parte.ordem}`,
          parte.mensagemId
            ? eq(enviosIa.mensagemId, parte.mensagemId)
            : isNull(enviosIa.mensagemId),
        ),
      )
      .limit(1);
    if (antes) continue;
    const [pega] = await db
      .update(enviosIa)
      .set({ status: "enviando", tentativas: sql`${enviosIa.tentativas} + 1` })
      .where(and(eq(enviosIa.id, parte.id), eq(enviosIa.status, "pendente")))
      .returning();
    if (!pega) continue;
    emAndamento.add(conversaId);
    envios.push(
      enviarParte(db, deps, pega)
        .catch((e) =>
          console.error("[carteiro da IA]", e instanceof Error ? e.message : e),
        )
        .finally(() => emAndamento.delete(conversaId)),
    );
  }
  if (esperar) await Promise.all(envios);
  return envios.length;
}

async function cancelarResto(
  db: Db,
  parte: typeof enviosIa.$inferSelect,
  motivo: string,
) {
  await db
    .update(enviosIa)
    .set({ status: "cancelada", motivo })
    // só as partes de respostas; os lembretes de horário seguem na fila (03/12/2026)
    .where(
      and(
        eq(enviosIa.conversaId, parte.conversaId),
        eq(enviosIa.status, "pendente"),
        isNotNull(enviosIa.mensagemId),
      ),
    );
}

/** A IA ainda pode mandar esta parte? `m` = por que não. Conferido antes e DURANTE o "digitando" (01/01/2027). */
async function conferirParte(
  db: Db,
  deps: DepsCarteiro,
  parte: typeof enviosIa.$inferSelect,
) {
  const [l] = await db
    .select({
      ia: clinicaIa,
      w: clinicaWhatsapp,
      contato: contatos,
      cv: conversas,
    })
    .from(conversas)
    .innerJoin(clinicaIa, eq(clinicaIa.clinicaId, conversas.clinicaId))
    .innerJoin(
      clinicaWhatsapp,
      eq(clinicaWhatsapp.clinicaId, conversas.clinicaId),
    )
    .innerJoin(contatos, eq(contatos.id, conversas.contatoId))
    .where(eq(conversas.id, parte.conversaId));
  const agora = deps.agora();
  const motivo = !l
    ? "conversa apagada"
    : l.ia.modoResposta !== "ia"
      ? "a IA foi desligada"
      : !l.contato.iaLigada
        ? "resposta desligada para este contato"
        : l.cv.iaPausadaAte && l.cv.iaPausadaAte > agora
          ? "alguém da equipe assumiu a conversa"
          : !whatsappPronto(l.w)
            ? "o WhatsApp do cliente desconectou"
            : null;
  // 11/12/2026 (pedido do Matheus): a pessoa escreveu DEPOIS que esta resposta foi montada? O que ainda
  // não saiu ficou velho ("O que você precisa?" quando ela já disse). Cancela o resto; o atendente
  // responde de novo, lendo tudo, a partir do que já foi enviado.
  // Arquivo pedido não fica velho (23/12/2026): "obrigado!" no meio das 8 fotos do cardápio não corta o resto.
  const velha =
    !motivo && l && parte.mensagemId && !parte.arquivoBaseId
      ? (
          await db
            .select({ id: mensagens.id })
            .from(mensagens)
            .where(
              and(
                eq(mensagens.conversaId, parte.conversaId),
                eq(mensagens.direcao, "entrada"),
                // mais nova que a mensagem que esta resposta responde e ainda sem resposta da IA
                sql`${mensagens.criadaEm} > (select m2.criada_em from ${mensagens} m2 where m2.id = ${parte.mensagemId})`,
                sql`not exists (select 1 from ${respostasIa} r where r.mensagem_id = ${mensagens.id})`,
              ),
            )
            .limit(1)
        ).length > 0
      : false;
  return { l, m: motivo ?? (velha ? "o contato escreveu de novo; a IA responde tudo junto" : null) };
}

/** Pedaço de "digitando": entre um e outro, confere se a pessoa escreveu de novo. */
const DIGITAR_PEDACO_MS = 4_000;
/** O fim do "digitando" vai junto com o texto, para a mensagem sair logo depois dele. */
const DIGITAR_FIM_MS = 1_500;

async function cancelarParte(db: Db, parte: typeof enviosIa.$inferSelect, m: string) {
  await db
    .update(enviosIa)
    .set({ status: "cancelada", motivo: m })
    .where(eq(enviosIa.id, parte.id));
  await cancelarResto(db, parte, m);
}

async function enviarParte(
  db: Db,
  deps: DepsCarteiro,
  parte: typeof enviosIa.$inferSelect,
) {
  const { l, m: parar } = await conferirParte(db, deps, parte);
  if (parar || !l) return cancelarParte(db, parte, parar ?? "cancelado");
  if (parte.modelo?.tipo === "lembrete") {
    const { lembreteFoiDesligado } = await import("./reservas");
    if (await lembreteFoiDesligado(db, parte.clinicaId, parte.id)) {
      await db.update(enviosIa).set({ status: "cancelada", motivo: "o lembrete de reserva foi desligado" }).where(eq(enviosIa.id, parte.id));
      return;
    }
  }
  // parte que é um ARQUIVO da base (18/12/2026, ex.: cardápio em PDF): lê o original guardado
  const arquivo = parte.arquivoBaseId
    ? (
        await db
          .select()
          .from(baseArquivos)
          .where(and(eq(baseArquivos.baseId, parte.arquivoBaseId), eq(baseArquivos.clinicaId, parte.clinicaId)))
      )[0]
    : undefined;
  if (parte.arquivoBaseId && !arquivo) {
    await db
      .update(enviosIa)
      .set({ status: "cancelada", motivo: "o arquivo foi tirado da base de dados" })
      .where(eq(enviosIa.id, parte.id));
    return;
  }
  const ehImagem = !!arquivo?.tipo.startsWith("image/");
  // o texto que fica na conversa é o mesmo que o WhatsApp devolve na cópia ("[documento] Cardápio")
  const textoDaParte = arquivo ? `[${ehImagem ? "imagem" : "documento"}] ${parte.texto}` : parte.texto;
  try {
    anotarEnvioDaIa(parte.conversaId, textoDaParte); // a cópia que o WhatsApp devolve não é "humano assumiu"
    // documento às vezes volta sem a legenda: anota as duas formas, para nunca parecer que a equipe assumiu
    if (arquivo && !ehImagem) anotarEnvioDaIa(parte.conversaId, "[documento]");
    // porta única (03/12/2026): Evolution ou API oficial da Meta, conforme o cliente
    const { provedorDoCliente } = await import("./whatsapp/provedor");
    const porta = await provedorDoCliente(db, l.w, deps.evo);
    // na Meta, o "digitando…" precisa do id da mensagem do contato que está sendo respondida
    const respondendo =
      porta.tipo === "meta" && parte.mensagemId
        ? ((
            await db
              .select({ w: mensagens.whatsappId })
              .from(mensagens)
              .where(eq(mensagens.id, parte.mensagemId))
          )[0]?.w ?? null)
        : null;
    // janela de 24 h (etapa 5): na Meta, mensagem automática (lembrete) fora das 24 h só como modelo aprovado
    let idWhats: string | null;
    let usouModelo: string | null = null;
    const { dentroDaJanela, modeloAprovado } =
      await import("./whatsapp/meta-modelos");
    if (
      porta.tipo === "meta" &&
      !parte.mensagemId &&
      !(await dentroDaJanela(db, parte.conversaId, deps.agora()))
    ) {
      const modelo = parte.modelo
        ? await modeloAprovado(db, parte.clinicaId, parte.modelo.tipo)
        : null;
      if (!modelo || !parte.modelo) {
        const motivo =
          "fora das 24 h da Meta e sem modelo aprovado para esta mensagem";
        await db
          .update(enviosIa)
          .set({ status: "cancelada", motivo })
          .where(eq(enviosIa.id, parte.id));
        return;
      }
      usouModelo = modelo.nome;
      idWhats = await porta.enviarModelo(l.contato.telefone, {
        nome: modelo.nome,
        idioma: modelo.idioma,
        variaveis: parte.modelo.variaveis,
      });
    } else if (arquivo) {
      idWhats = await porta.enviarMidia(l.contato.telefone, {
        tipo: ehImagem ? "image" : "document",
        base64: arquivo.conteudo,
        mimetype: arquivo.tipo,
        legenda: parte.texto,
        nomeArquivo: arquivo.nomeArquivo,
      });
    } else {
      // 01/01/2027 (Rock's): quem escrevia durante o "digitando" recebia a resposta velha e depois outra igual.
      // Agora digita em pedaços e confere entre eles. (Na Meta o "digitando" não segura a espera: segue inteiro.)
      let falta = parte.digitarMs;
      while (porta.tipo !== "meta" && parte.mensagemId && falta > DIGITAR_FIM_MS) {
        const pedaco = Math.min(DIGITAR_PEDACO_MS, falta - DIGITAR_FIM_MS);
        try {
          await porta.mostrarDigitando(l.contato.telefone, pedaco, respondendo);
        } catch {
          break; // o "digitando" nunca atrapalha a resposta: manda com o tempo que falta
        }
        falta -= pedaco;
        const { m } = await conferirParte(db, deps, parte);
        if (m) return cancelarParte(db, parte, m);
      }
      idWhats = await porta.enviarTexto(l.contato.telefone, parte.texto, {
        digitarMs: falta,
        respondendo,
      });
    }
    // se a cópia do webhook chegou antes, só corrige a origem para "ia"
    const [m] = await db
      .insert(mensagens)
      .values({
        clinicaId: parte.clinicaId,
        conversaId: parte.conversaId,
        direcao: "saida",
        origem: "ia",
        texto: textoDaParte,
        whatsappId: idWhats,
        modelo: usouModelo,
        criadaEm: deps.agora(),
      })
      .onConflictDoUpdate({
        target: mensagens.whatsappId,
        set: { origem: "ia" },
      })
      .returning({ id: mensagens.id });
    await db
      .update(enviosIa)
      .set({ status: "enviada", enviadaEm: deps.agora() })
      .where(eq(enviosIa.id, parte.id));
    if (parte.mensagemId && m) {
      await db
        .update(respostasIa)
        .set({ respostaMensagemId: m.id })
        .where(
          and(
            eq(respostasIa.mensagemId, parte.mensagemId),
            isNull(respostasIa.respostaMensagemId),
          ),
        );
    }
    avisarTelaMudou();
  } catch (e) {
    const erro = (e instanceof Error ? e.message : "erro desconhecido").slice(
      0,
      300,
    );
    await db
      .update(enviosIa)
      .set({ status: "erro", motivo: erro })
      .where(eq(enviosIa.id, parte.id));
    await cancelarResto(db, parte, "a parte anterior deu erro");
    throw e;
  }
}

/** A conversa ainda tem partes para sair? (enquanto tiver, a IA não começa outra resposta) */
export async function conversaOcupada(db: Db, conversaId: string) {
  const [x] = await db
    .select({ id: enviosIa.id })
    .from(enviosIa)
    // lembretes de horário (sem mensagem de origem, 03/12/2026) ficam na fila por dias: não ocupam a conversa
    .where(
      and(
        eq(enviosIa.conversaId, conversaId),
        inArray(enviosIa.status, ["pendente", "enviando"]),
        isNotNull(enviosIa.mensagemId),
      ),
    )
    .limit(1);
  return !!x;
}
