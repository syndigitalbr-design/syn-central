import { randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import {
  clinicas,
  clinicaWhatsapp,
  contatos,
  conversas,
  mensagens,
  preferencias,
  recursosControle,
} from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { webhookNoMotor, type Evolution } from "./integracoes/evolution";
import { foiEnvioDaIa } from "./envios-ia";
import { anotarLid } from "./whatsapp/lid";
import { decidirAudio, PREFIXO_AUDIO, TRANSCREVENDO } from "./audio-ia";
import { AUTOR_AUTOMATICA, codigoNoGrupo, ehRespostaAutomatica, humanoAssumiu, type Enviar } from "./pausa-humana";
import type { Resumir } from "./resumo-humano";
import { ehMeta, phoneNumberIdDe } from "./whatsapp/meta-entrada";

/**
 * ENTRADA DIRETA DO WHATSAPP NO PAINEL (23/11/2026).
 *
 * Antes: Evolution → n8n (WF 02) → banco. O WF 02 tinha uma resposta fixa ("🤖 Olá, … resposta
 * automática de teste") e um filtro de teste (só um número passava), e respondia junto com a IA
 * do painel. Agora: Evolution → painel, pela rede interna do servidor (sem passar pela internet
 * nem pela Cloudflare). O painel grava cada mensagem (igual ao contrato @gravar_mensagem) e o
 * atendente de IA responde. O n8n sai do caminho das mensagens.
 *
 * Segurança: o endereço tem um segredo aleatório (guardado no banco, nunca em arquivo).
 * Proteção: se o painel não se alcança pelo endereço interno, NADA é trocado (continua no n8n).
 */

const CHAVE_SEGREDO = "whatsapp.segredo_entrada";
const CHAVE_SITUACAO = "whatsapp.entrada";
/** Endereço do painel dentro do servidor (Easypanel: projeto agenciadeia, app syn-central). */
const BASE_PADRAO = "http://agenciadeia_syn-central:3000";
/** ID do WF 02 ("motor" antigo das mensagens) no n8n. Outro ID: variável N8N_WF02_ID. */
export const WF02_PADRAO = "gDV39ZxVv7vEtUUi";

export const baseInterna = () =>
  (process.env.PAINEL_URL_INTERNA || BASE_PADRAO).replace(/\/+$/, "");

async function lerPreferencia<T>(
  db: Db,
  chave: string,
): Promise<T | undefined> {
  const [p] = await db
    .select()
    .from(preferencias)
    .where(eq(preferencias.chave, chave));
  return p?.valor as T | undefined;
}
async function gravarPreferencia(db: Db, chave: string, valor: unknown) {
  await db
    .insert(preferencias)
    .values({ chave, valor })
    .onConflictDoUpdate({
      target: preferencias.chave,
      set: { valor, atualizadoEm: new Date() },
    });
}

/** O segredo do endereço (cria na primeira vez). */
export async function segredoDaEntrada(db: Db): Promise<string> {
  const atual = await lerPreferencia<string>(db, CHAVE_SEGREDO);
  if (typeof atual === "string" && atual.length >= 32) return atual;
  const novo = randomBytes(24).toString("hex");
  await gravarPreferencia(db, CHAVE_SEGREDO, novo);
  return novo;
}

export async function conferirSegredo(
  db: Db,
  recebido: string,
): Promise<boolean> {
  const certo = Buffer.from(await segredoDaEntrada(db));
  const veio = Buffer.from(recebido);
  return certo.length === veio.length && timingSafeEqual(certo, veio);
}

export const enderecoDaEntrada = async (db: Db) =>
  `${baseInterna()}/api/whatsapp/entrada/${await segredoDaEntrada(db)}`;

export type SituacaoEntrada = { ok: boolean; em: string; detalhe: string };
export const lerSituacaoEntrada = (db: Db) =>
  lerPreferencia<SituacaoEntrada>(db, CHAVE_SITUACAO);

/** Para onde as instâncias devem mandar as mensagens: o painel (se ele se alcança) ou o n8n. */
export async function destinoDoWebhook(db: Db): Promise<string | undefined> {
  if ((await lerSituacaoEntrada(db))?.ok) return enderecoDaEntrada(db);
  const { lerChave } = await import("./integracoes/chaves");
  return (await lerChave(db, "N8N_WEBHOOK_WHATSAPP")) || undefined;
}

/** Os números que têm grupo no painel, ou a IA ligada em algum grupo do próprio cliente. */
async function instanciasComGrupo(db: Db): Promise<Set<string>> {
  const usa = new Set<string>();
  const grupos = await db
    .select({ config: recursosControle.config })
    .from(recursosControle)
    .where(and(isNotNull(recursosControle.whatsappGrupoId), isNull(recursosControle.excluidoEm)));
  for (const g of grupos) {
    const i = (g.config as { instancia?: string } | null)?.instancia;
    if (i) usa.add(i);
  }
  const { lerGrupos } = await import("./quem-responde");
  const clientes = await db.select({ id: clinicaWhatsapp.clinicaId, i: clinicaWhatsapp.instancia }).from(clinicaWhatsapp).where(isNotNull(clinicaWhatsapp.instancia));
  for (const c of clientes) {
    const cfg = await lerGrupos(db, c.id);
    if (cfg.modo === "todos" || (cfg.modo === "escolhidos" && cfg.liberados.length)) usa.add(c.i!);
  }
  return usa;
}

/**
 * Confere se o painel se alcança pelo endereço interno e, se sim, aponta o webhook de TODAS as
 * instâncias (clientes e Controle) para ele e desliga o WF 02 do n8n. Roda quando o painel liga e
 * de 10 em 10 min.
 */
export async function prepararEntrada(
  db: Db,
  evo: Evolution,
  buscar: typeof fetch = fetch,
  /** Desliga o WF 02 no n8n (true = estava ligado e foi desligado agora). */
  desligarMotor?: () => Promise<boolean>,
): Promise<SituacaoEntrada & { instancias: string[] }> {
  const em = new Date().toISOString();
  try {
    const r = await buscar(`${baseInterna()}/api/saude`, {
      signal: AbortSignal.timeout(4_000),
      cache: "no-store",
    });
    if (!r.ok) throw new Error(`respondeu ${r.status}`);
  } catch (e) {
    const s = {
      ok: false,
      em,
      detalhe: `O painel não se alcança em ${baseInterna()} (${e instanceof Error ? e.message : e}). As mensagens continuam indo para o n8n.`,
    };
    await gravarPreferencia(db, CHAVE_SITUACAO, s);
    return { ...s, instancias: [] };
  }
  const url = await enderecoDaEntrada(db);
  const deClientes = await db
    .select({ i: clinicaWhatsapp.instancia })
    .from(clinicaWhatsapp)
    .innerJoin(clinicas, eq(clinicas.id, clinicaWhatsapp.clinicaId))
    .where(
      and(isNotNull(clinicaWhatsapp.instancia), isNull(clinicas.excluidaEm)),
    );
  const doControle = await db
    .select({ i: recursosControle.instancia })
    .from(recursosControle)
    .where(
      and(
        isNotNull(recursosControle.instancia),
        isNull(recursosControle.excluidoEm),
      ),
    );
  const instancias = [
    ...new Set([...deClientes, ...doControle].map((x) => x.i!)),
  ];
  const comGrupo = await instanciasComGrupo(db);
  const erros: string[] = [];
  const semGrupos: string[] = [];
  for (const i of instancias) {
    try {
      if ((await evo.status(i)) === "inexistente") continue;
      if (!webhookNoMotor(await evo.webhook(i), url))
        await evo.definirWebhook(i, url);
      await db
        .update(clinicaWhatsapp)
        .set({ webhookOk: true, webhookUrl: url })
        .where(eq(clinicaWhatsapp.instancia, i));
    } catch (e) {
      erros.push(`${i}: ${e instanceof Error ? e.message : e}`);
      continue;
    }
    // só os números que têm grupo no painel recebem mensagem de grupo (22/12/2026)
    if (comGrupo.has(i)) {
      try {
        if (await evo.ouvirGrupos(i)) console.log(`[entrada whatsapp] ${i}: mensagens de grupo ligadas`);
      } catch (e) {
        console.error(`[entrada whatsapp] grupos de ${i}`, e instanceof Error ? e.message : e);
        semGrupos.push(i);
      }
    }
  }
  // o WF 02 do n8n respondia uma mensagem fixa (só para um número): desliga, já que o painel
  // recebe tudo agora (autorizado pelo Matheus em 24/11/2026). Só quando TODAS foram apontadas.
  if (!erros.length && desligarMotor) {
    try {
      if (await desligarMotor())
        console.log("[entrada whatsapp] WF 02 do n8n desligado");
    } catch (e) {
      erros.push(`WF 02 do n8n: ${e instanceof Error ? e.message : e}`);
    }
  }
  const s = {
    ok: true,
    em,
    detalhe: erros.length
      ? `Mensagens direto no painel, menos: ${erros.join("; ")}`
      : `As mensagens do WhatsApp chegam direto no painel.${semGrupos.length ? ` Grupos sem chegar: ${semGrupos.join(", ")}.` : ""}`,
  };
  await gravarPreferencia(db, CHAVE_SITUACAO, s);
  return { ...s, instancias };
}

// ── Recebendo uma mensagem ──

type Chave = {
  remoteJid?: string;
  fromMe?: boolean;
  id?: string;
  participant?: string;
  remoteJidAlt?: string;
  senderPn?: string;
  participantAlt?: string;
};
type DadosMensagem = {
  key?: Chave;
  pushName?: string;
  message?: Record<string, unknown>;
  messageTimestamp?: unknown;
  senderPn?: string;
};

/** Texto da mensagem (ou um marcador para áudio, imagem…). null = não é conversa (reação, apagou, etc.). */
export function textoDaMensagem(
  m: Record<string, unknown> | undefined,
): string | null {
  if (!m) return null;
  const dentro = (m.ephemeralMessage ??
    m.viewOnceMessage ??
    m.viewOnceMessageV2 ??
    m.documentWithCaptionMessage) as
    { message?: Record<string, unknown> } | undefined;
  if (dentro?.message) return textoDaMensagem(dentro.message);
  const o = (k: string) => m[k] as Record<string, unknown> | undefined;
  const t = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  if (t(m.conversation)) return t(m.conversation);
  if (t(o("extendedTextMessage")?.text))
    return t(o("extendedTextMessage")?.text);
  for (const [k, nome] of [
    ["imageMessage", "imagem"],
    ["videoMessage", "vídeo"],
    ["documentMessage", "documento"],
  ] as const) {
    if (o(k))
      return t(o(k)?.caption) ? `[${nome}] ${o(k)!.caption}` : `[${nome}]`;
  }
  if (o("audioMessage")) return "[áudio]";
  if (o("stickerMessage")) return "[figurinha]";
  if (o("locationMessage") || o("liveLocationMessage")) return "[localização]";
  if (o("contactMessage") || o("contactsArrayMessage")) return "[contato]";
  if (t(o("buttonsResponseMessage")?.selectedDisplayText))
    return t(o("buttonsResponseMessage")?.selectedDisplayText);
  if (t(o("listResponseMessage")?.title))
    return t(o("listResponseMessage")?.title);
  if (t(o("templateButtonReplyMessage")?.selectedDisplayText))
    return t(o("templateButtonReplyMessage")?.selectedDisplayText);
  return null; // reação, mensagem apagada/editada, enquete, chamada…
}

/**
 * Para quem responder. O WhatsApp às vezes manda um identificador interno ("…@lid") no lugar do
 * número: aí usa o número de verdade, se vier junto; senão guarda o "…@lid" inteiro (a Evolution
 * aceita mandar para ele).
 */
export function telefoneDe(d: DadosMensagem): string | null {
  const k = d.key ?? {};
  const jid = k.remoteJid ?? "";
  if (
    !jid ||
    jid === "status@broadcast" ||
    jid.endsWith("@newsletter") ||
    jid.endsWith("@broadcast")
  )
    return null;
  if (jid.endsWith("@g.us")) return jid;
  const numero = [jid, k.remoteJidAlt, k.senderPn, d.senderPn].find(
    (j) => typeof j === "string" && j.endsWith("@s.whatsapp.net"),
  );
  if (numero) return numero.split("@")[0].replace(/\D/g, "");
  return jid.endsWith("@lid")
    ? jid
    : jid.split("@")[0].replace(/\D/g, "") || null;
}

function quando(ts: unknown): Date {
  const n =
    typeof ts === "number"
      ? ts
      : typeof ts === "string"
        ? Number(ts)
        : Number((ts as { low?: number } | null)?.low);
  const d = Number.isFinite(n) && n > 0 ? new Date(n * 1000) : null;
  const agora = Date.now();
  return d && Math.abs(agora - d.getTime()) < 24 * 3600_000
    ? new Date(Math.min(d.getTime(), agora))
    : new Date(agora);
}

/** Grava uma mensagem do webhook da Evolution. Devolve o que fez (para os testes e o log). */
/** Quem transcreve o áudio de uma mensagem (trocável nos testes). Padrão: Evolution + OpenAI. */
export type Ouvir = (p: {
  db: Db;
  instancia: string;
  chave: { id: string; remoteJid?: string; fromMe?: boolean };
  mensagem?: Record<string, unknown>;
  mensagemId: string;
  clinicaId: string;
  segundos: number;
  /** De qual conversa (ou grupo) é o áudio: vai para o livro de gastos. */
  conversaId?: string;
  contatoId?: string;
}) => Promise<void>;

const ouvirDeVerdade: Ouvir = async (p) => {
  // API oficial (03/12/2026): o áudio vem pelo id da mídia na Meta
  const metaMidiaId =
    ehMeta(p.instancia) && typeof p.mensagem?.metaMidiaId === "string"
      ? p.mensagem.metaMidiaId
      : null;
  const [
    { transcreverMensagem, transcreverOpenAi, base64DaMensagem },
    { evolution },
    { lerChave },
    { contarCusto },
  ] = await Promise.all([
    import("./audio-ia"),
    import("./integracoes/evolution"),
    import("./integracoes/chaves"),
    import("./ia-atendente"),
  ]);
  const chave = await lerChave(p.db, "OPENAI_API_KEY");
  await transcreverMensagem(p.db, p.mensagemId, p.segundos, {
    // o áudio que já veio na mensagem (webhook com base64) ou pedido à Evolution
    baixar: async () => {
      if (metaMidiaId) {
        const { metaDoCliente } = await import("./whatsapp/meta-cliente");
        return (await metaDoCliente(p.db, p.clinicaId)).meta.baixarMidia(
          metaMidiaId,
        );
      }
      return (
        base64DaMensagem(p.mensagem) ??
        (await evolution()).baixarMidia(p.instancia, p.chave, p.mensagem)
      );
    },
    transcrever: async (dados, tipo) => {
      if (!chave)
        throw new Error("falta a chave da OpenAI em Configurações → APIs");
      return transcreverOpenAi(chave, dados, tipo);
    },
    contarCusto: (micro) =>
      contarCusto(p.db, p.clinicaId, micro, {
        tipo: "audio",
        modelo: "gpt-4o-transcribe",
        conversaId: p.conversaId,
        contatoId: p.contatoId,
      }),
  });
};

/** O áudio que veio nesta mensagem (também dentro de mensagem temporária), com a duração. */
function audioDe(
  m: Record<string, unknown> | undefined,
): { segundos: number } | null {
  if (!m) return null;
  const dentro = (m.ephemeralMessage ??
    m.viewOnceMessage ??
    m.viewOnceMessageV2) as { message?: Record<string, unknown> } | undefined;
  if (dentro?.message) return audioDe(dentro.message);
  const a = m.audioMessage as { seconds?: unknown } | undefined;
  return a ? { segundos: Number(a.seconds) || 0 } : null;
}

export async function receberEvento(
  db: Db,
  corpo: unknown,
  enviar?: Enviar,
  resumir?: Resumir,
  ouvir: Ouvir = ouvirDeVerdade,
): Promise<string> {
  const ev = corpo as {
    event?: string;
    instance?: string;
    data?: DadosMensagem | DadosMensagem[];
  };
  const evento = String(ev?.event ?? "")
    .toLowerCase()
    .replace(/_/g, ".");
  // 14/12/2026 (bug: "só 1 risco, a mensagem não chega"): a conexão cai e volta sem parar. Diz o estado
  // e o motivo que o WhatsApp deu (401 = desconectado pelo celular, 440 = outro aparelho tomou a sessão,
  // 515 = precisa reiniciar, 408 = sem resposta…), para aparecer em /api/saude
  if (evento === "connection.update") {
    const c = (Array.isArray(ev.data) ? ev.data[0] : ev.data) as { state?: unknown; statusReason?: unknown } | undefined;
    return `conexão ${String(ev.instance ?? "?")}: ${String(c?.state ?? "?")} (motivo ${String(c?.statusReason ?? "?")})`;
  }
  if (evento !== "messages.upsert") return "ignorado: evento";
  const lista = Array.isArray(ev.data) ? ev.data : ev.data ? [ev.data] : [];
  const feitos: string[] = [];
  for (const d of lista)
    feitos.push(
      await gravarUma(db, String(ev.instance ?? ""), d, enviar, resumir, ouvir),
    );
  if (feitos.some((f) => f === "gravada")) avisarTelaMudou();
  return feitos.join(", ") || "ignorado: vazio";
}

/**
 * Mensagens da API oficial (Meta, 03/12/2026): cada uma vira o formato comum e passa pela MESMA
 * gravação da Evolution (contato, conversa, áudio, IA). Devolve o que fez com cada uma.
 */
export async function receberMensagensMeta(
  db: Db,
  lista: { phoneNumberId: string; dados: DadosMensagem }[],
  ouvir: Ouvir = ouvirDeVerdade,
): Promise<string[]> {
  const { instanciaMeta } = await import("./whatsapp/meta-entrada");
  const feitos: string[] = [];
  for (const m of lista)
    feitos.push(
      await gravarUma(
        db,
        instanciaMeta(m.phoneNumberId),
        m.dados,
        undefined,
        undefined,
        ouvir,
      ),
    );
  if (feitos.some((f) => f === "gravada")) avisarTelaMudou();
  return feitos;
}

async function gravarUma(
  db: Db,
  instancia: string,
  d: DadosMensagem,
  enviar?: Enviar,
  resumir?: Resumir,
  ouvir?: Ouvir,
): Promise<string> {
  const k = d.key ?? {};
  if (!instancia || !k.id) return "ignorado: sem id";
  const telefone = telefoneDe(d);
  if (!telefone) return "ignorado: não é conversa";
  // 14/12/2026: o contato usa o endereço novo (@lid)? anota, para o "digitando…" ir para ele também
  if (k.remoteJid?.endsWith("@lid") && /^\d+$/.test(telefone)) anotarLid(instancia, telefone, k.remoteJid);
  let texto = textoDaMensagem(d.message);
  if (texto === null) return "ignorado: sem texto";
  const audio = audioDe(d.message);
  const grupo = telefone.endsWith("@g.us");
  const deMim = k.fromMe === true;

  // de quem é: grupo cadastrado no Controle vem antes; senão, o cliente dono da instância
  let dono: { clinicaId: string | null; recursoId: string | null } | null =
    null;
  if (grupo) {
    const [r] = await db
      .select({ id: recursosControle.id, config: recursosControle.config })
      .from(recursosControle)
      .where(
        and(
          eq(recursosControle.whatsappGrupoId, telefone),
          isNull(recursosControle.excluidoEm),
        ),
      );
    if (r) {
      // dois números nossos no mesmo grupo: só o número do grupo trata (senão um responderia ao outro)
      const doGrupo = (r.config as { instancia?: string } | null)?.instancia;
      if (doGrupo && doGrupo !== instancia) return "ignorado: grupo de outro número";
      dono = { clinicaId: null, recursoId: r.id };
    }
  }
  if (!dono) {
    // API oficial (03/12/2026): o "meta:<Phone Number ID>" acha o cliente pelo número na Meta
    const [c] = await db
      .select({ id: clinicas.id })
      .from(clinicaWhatsapp)
      .innerJoin(clinicas, eq(clinicas.id, clinicaWhatsapp.clinicaId))
      .where(
        and(
          ehMeta(instancia)
            ? eq(clinicaWhatsapp.metaPhoneNumberId, phoneNumberIdDe(instancia))
            : eq(clinicaWhatsapp.instancia, instancia),
          isNull(clinicas.excluidaEm),
        ),
      );
    if (c) dono = { clinicaId: c.id, recursoId: null };
  }
  if (!dono) return "ignorado: instância sem dono";
  // 22/12/2026: grupo que não é do painel (família, amigos, fornecedores do dono) não é nem gravado.
  // Só entra se a IA do cliente estiver ligada nele.
  if (grupo && dono.clinicaId) {
    const { grupoLiberado, lerGrupos } = await import("./quem-responde");
    if (!grupoLiberado(await lerGrupos(db, dono.clinicaId), telefone)) return "ignorado: grupo fora do painel";
  }
  // grupo ✍️ Anotar reservas (22/12/2026): áudio da equipe é transcrito e vira reserva
  const anotar = grupo && dono.recursoId ? await (await import("./reservas-grupo")).grupoDeAnotar(db, dono.recursoId) : null;
  const ouvirAnotar = !!(anotar && audio && ouvir);
  if (ouvirAnotar) texto = TRANSCREVENDO;
  // áudio do contato num cliente com "IA ouve áudio" ligado (e no plano): transcreve depois de gravar
  let ouvirEste = false;
  if (audio && !deMim && !grupo && dono.clinicaId) {
    const decisao = await decidirAudio(db, dono.clinicaId, audio.segundos);
    if (decisao.ouvir) {
      ouvirEste = true;
      texto = TRANSCREVENDO;
    } else texto = decisao.texto;
  }

  const doDono = and(
    dono.clinicaId
      ? eq(contatos.clinicaId, dono.clinicaId)
      : eq(contatos.recursoId, dono.recursoId!),
    eq(contatos.telefone, telefone),
  );
  const nome =
    !grupo && !deMim && d.pushName?.trim() ? d.pushName.trim() : null;
  await db
    .insert(contatos)
    .values({ ...dono, telefone, nome })
    .onConflictDoNothing();
  const [contato] = await db.select().from(contatos).where(doDono);
  if (!contato) return "ignorado: contato";
  if (nome && contato.nome !== nome)
    await db.update(contatos).set({ nome }).where(eq(contatos.id, contato.id));

  await db
    .insert(conversas)
    .values({ ...dono, contatoId: contato.id })
    .onConflictDoNothing();
  const [conversa] = await db
    .select({ id: conversas.id })
    .from(conversas)
    .where(
      and(eq(conversas.contatoId, contato.id), eq(conversas.status, "aberta")),
    );
  if (!conversa) return "ignorado: conversa";
  // cópia de uma resposta que a IA acabou de mandar: é da IA, não da equipe
  const daIa = deMim && foiEnvioDaIa(conversa.id, texto);
  // mensagem de ausência do WhatsApp Business (21/12/2026): não é a equipe, não pausa a IA
  const automatica = deMim && !daIa && !grupo && !!dono.clinicaId && (await ehRespostaAutomatica(db, conversa.id, quando(d.messageTimestamp)));

  const [m] = await db
    .insert(mensagens)
    .values({
      ...dono,
      conversaId: conversa.id,
      direcao: deMim ? "saida" : "entrada",
      origem: daIa ? "ia" : deMim ? "humano" : "paciente",
      texto,
      whatsappId: k.id,
      autorNome: automatica ? AUTOR_AUTOMATICA : grupo && !deMim ? d.pushName?.trim() || null : null,
      autorNumero:
        grupo && k.participant
          ? k.participant.split("@")[0].replace(/\D/g, "") || null
          : null,
      criadaEm: quando(d.messageTimestamp),
    })
    .onConflictDoNothing({ target: mensagens.whatsappId })
    .returning({ id: mensagens.id });
  if (!m) return "repetida";
  if (ouvirEste && ouvir && dono.clinicaId) {
    const clinicaId = dono.clinicaId;
    const id = k.id!;
    // nunca derruba a gravação: a transcrição roda por fora
    void Promise.resolve()
      .then(() =>
        ouvir({
          db,
          instancia,
          chave: { id, remoteJid: k.remoteJid, fromMe: k.fromMe },
          mensagem: d.message,
          mensagemId: m.id,
          clinicaId,
          segundos: audio?.segundos ?? 0,
          conversaId: conversa.id,
          contatoId: contato.id,
        }),
      )
      .catch((e) =>
        console.error("[áudio]", e instanceof Error ? e.message : e),
      );
  }
  try {
    // alguém da empresa respondeu pelo celular: a IA para nesta conversa (humano assumiu)
    if (deMim && !daIa && !automatica && !grupo && dono.clinicaId) {
      await humanoAssumiu(
        db,
        {
          conversaId: conversa.id,
          clinicaId: dono.clinicaId,
          contatoId: contato.id,
        },
        enviar,
        resumir,
      );
    }
    // "IA 4821" no grupo de alertas: a IA volta naquela conversa
    if (grupo && dono.recursoId)
      await codigoNoGrupo(db, dono.recursoId, texto, enviar);
    // grupo de reservas (18/12/2026): "hoje", "amanhã", "cancelar 4821", "fechar sexta"…
    const quem = deMim ? "celular-da-empresa" : (k.participant?.split("@")[0].replace(/\D/g, "") || d.pushName?.trim() || "equipe");
    const autor = deMim ? null : d.pushName?.trim() || null;
    const onde = { conversaId: conversa.id, contatoId: contato.id };
    if (grupo && dono.recursoId) {
      const { comandoDeReserva, mudarNoGrupoDeReservas } = await import("./reservas-grupo");
      const comando = await comandoDeReserva(db, dono.recursoId, texto, enviar);
      // "aumenta 5 lugares na reserva do João" (30/12/2026)
      if (!comando && !anotar && !audio) await mudarNoGrupoDeReservas(db, dono.recursoId, texto, enviar, { quem, autor, ...onde });
    }
    // grupo ✍️ Anotar reservas (22/12/2026): texto vira reserva na hora; áudio, depois de transcrito
    if (anotar && dono.recursoId) {
      const recursoId = dono.recursoId;
      const { anotarNoGrupo } = await import("./reservas-grupo");
      if (ouvirAnotar) {
        const mensagemId = m.id;
        const id = k.id!;
        void ouvir!({ db, instancia, chave: { id, remoteJid: k.remoteJid, fromMe: k.fromMe }, mensagem: d.message, mensagemId, clinicaId: anotar.clinicaId, segundos: audio?.segundos ?? 0, ...onde })
          .then(async () => {
            const [x] = await db.select({ texto: mensagens.texto }).from(mensagens).where(eq(mensagens.id, mensagemId));
            if (x?.texto.startsWith(PREFIXO_AUDIO)) await anotarNoGrupo(db, recursoId, x.texto.slice(PREFIXO_AUDIO.length), enviar, { quem, autor, ...onde });
          })
          .catch((e) => console.error("[anotar reservas] áudio", e instanceof Error ? e.message : e));
      } else if (!audio) await anotarNoGrupo(db, recursoId, texto, enviar, { quem, autor, ...onde });
    }
    // grupo "Fale com a IA" (09/12/2026): a IA da SYN responde o dono, por fora, sem segurar a entrada
    if (grupo && dono.recursoId && !deMim && enviar) {
      const recursoId = dono.recursoId;
      const autorNumero = k.participant ? k.participant.split("@")[0].replace(/\D/g, "") || null : null;
      void import("./ia-grupo-dono")
        .then(({ responderNoGrupoDono }) => responderNoGrupoDono(db, { recursoId, conversaId: conversa.id, autorNumero, deMim, instancia }, { enviar }))
        .catch((e) => console.error("[ia do grupo]", e instanceof Error ? e.message : e));
    }
  } catch (e) {
    console.error(
      "[entrada whatsapp] pausa humana",
      e instanceof Error ? e.message : e,
    );
  }
  return "gravada";
}
