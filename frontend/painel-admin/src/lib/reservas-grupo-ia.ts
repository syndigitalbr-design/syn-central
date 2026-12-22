import { and, eq, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, reservas } from "@/db/schema";
import { lerInicio } from "./agenda-ia";
import { contarCusto } from "./ia-atendente";
import { custoDoUso, tokensEscritos, tokensLidos } from "./ia-modelos";
import { lerChave } from "./integracoes/chaves";
import { DIAS_SEMANA, criarReserva, dadosDe, diaDe, horaDe, lerConfigReservas, limitesDoDia, ocupacaoPorDia, textoAvisoReserva } from "./reservas";
import { criarClienteIa, type ClienteIa } from "./simulador";

/**
 * RESERVA ESCRITA NO GRUPO (21/12/2026, pedido do Matheus): o garçom escreve a reserva do jeito dele no
 * grupo de reservas ("mesa pra 6 sexta 20h no nome da Carla, 15 99999-0000, aniversário") e a reserva
 * entra no painel. O mesmo grupo que recebe os avisos da IA: um lugar só para a equipe olhar.
 *  - Só olha mensagem que PARECE reserva (tem número e fala de mesa, pessoas, dia ou hora). Conversa normal
 *    do grupo é ignorada, e os avisos do próprio sistema também.
 *  - Uma IA barata (Haiku) separa dia, hora, pessoas, nome, telefone e observação. Quem grava e confere é
 *    o painel: a IA não inventa, e se faltar dia, pessoas ou nome, a resposta diz o que faltou.
 *  - A reserva entra como da EQUIPE (origem "grupo"): sem o limite de pessoas da IA e mesmo com a noite
 *    cheia (com um alerta de lotação). Sem horário, entra no primeiro horário do dia com "horário a confirmar".
 *  - A resposta no grupo JÁ É o aviso (mesmo formato dos outros, "Feita neste grupo por Fulano"): não
 *    chega um segundo aviso igual.
 */
export type PedidoGrupo = { eReserva: boolean; dia: string | null; hora: string | null; pessoas: number | null; nome: string | null; telefone: string | null; obs: string };
export type LerReserva = (texto: string, ctx: { hoje: string; semana: string; clinicaId: string }) => Promise<PedidoGrupo | null>;

export const MODELO_GRUPO = "claude-haiku-5-5";

/** Avisos e respostas do próprio sistema começam com estes sinais: nunca viram reserva. */
const DO_SISTEMA = /^\s*(🟢|🟡|🔴|✅|✋|🧪|🍽️|⚠️|🔒|🔓|📋|🙋|🆕|📅)/u;
const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** A mensagem tem cara de reserva? (só então chama a IA, que custa) */
export function pareceReserva(texto: string): boolean {
  const t = texto.trim();
  if (t.length < 8 || t.length > 600 || DO_SISTEMA.test(t) || /feita (pela ia|neste grupo|pelo painel)/i.test(t)) return false;
  if (!/\d/.test(t)) return false;
  const s = sem(t);
  return /reserv|\bmesa|pessoa|lugar|\bpax\b|\d+\s*p\b/.test(s) && (/\d{1,2}\s*(h|:)|\d{1,2}\/\d{1,2}|hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|\bdia\b/.test(s));
}

const SISTEMA = [
  "Você lê UMA mensagem que alguém da equipe de um restaurante escreveu no grupo de reservas do WhatsApp e separa os dados da reserva de mesa.",
  "Responda SÓ com um JSON, sem texto em volta: {\"eReserva\": true|false, \"dia\": \"AAAA-MM-DD\"|null, \"hora\": \"HH:MM\"|null, \"pessoas\": número|null, \"nome\": \"...\"|null, \"telefone\": \"só dígitos\"|null, \"obs\": \"...\"}",
  "- eReserva = true só se a mensagem pede para FAZER uma reserva nova. Pergunta, comentário, lista, cancelamento ou conversa = false.",
  "- dia: use a data de hoje e o dia da semana que vêm no pedido para entender \"hoje\", \"amanhã\", \"sexta\" (a próxima, contando hoje), \"dia 23\" (deste mês, ou do próximo se já passou). Sem dia = null.",
  "- hora: \"20h\", \"8 da noite\", \"20:30\" → \"20:00\", \"20:00\", \"20:30\". Sem hora = null. Nunca invente.",
  "- pessoas: o número de pessoas ou lugares. nome: em nome de quem é a reserva (não quem escreveu). telefone: só os dígitos, se tiver.",
  "- obs: o resto que importa (aniversário, área, cadeirinha, \"lá fora\", \"bistrô\"), curto. Sem nada = \"\".",
].join("\n");

/** Lê o JSON da IA com cuidado (qualquer coisa fora do formato vira null). */
export function lerPedidoJson(bruto: string): PedidoGrupo | null {
  const m = bruto.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, unknown>;
    const s = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.replace(/[\r\n*_~`]+/g, " ").trim().slice(0, max) : null);
    const dia = s(j.dia, 10);
    const hora = s(j.hora, 5);
    const n = typeof j.pessoas === "number" ? j.pessoas : typeof j.pessoas === "string" && /^\d+$/.test(j.pessoas) ? +j.pessoas : null;
    return {
      eReserva: j.eReserva === true,
      dia: dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : null,
      hora: hora && /^([01]\d|2[0-3]):[0-5]\d$/.test(hora) ? hora : null,
      pessoas: n && Number.isInteger(n) && n > 0 && n < 2000 ? n : null,
      nome: s(j.nome, 80),
      telefone: s(j.telefone, 20)?.replace(/\D/g, "") || null,
      obs: s(j.obs, 200) ?? "",
    };
  } catch {
    return null;
  }
}

/** A leitura de verdade, pela API (entra no gasto do cliente; sem chave ou sem limite = não lê). */
export function criarLerReserva(db: Db, criar: (chave: string) => ClienteIa = criarClienteIa, chaveDe: (db: Db) => Promise<string | undefined> = (b) => lerChave(b, "ANTHROPIC_API_KEY")): LerReserva {
  return async (texto, ctx) => {
    const [cfg] = await db.select({ limite: clinicaIa.limiteMensalCentavos, gasto: clinicaIa.gastoMesCentavos }).from(clinicaIa).where(eq(clinicaIa.clinicaId, ctx.clinicaId));
    const chave = await chaveDe(db);
    if (!chave || (cfg && cfg.limite > 0 && cfg.gasto >= cfg.limite)) return null;
    const r = await criar(chave).beta.messages.create(
      {
        model: MODELO_GRUPO,
        max_tokens: 400,
        system: SISTEMA,
        messages: [{ role: "user", content: JSON.stringify({ hoje: ctx.hoje, diaDaSemanaDeHoje: ctx.semana, mensagem: texto.slice(0, 600) }) }],
        output_config: { effort: "low" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { timeout: 15_000, maxRetries: 1 },
    );
    await contarCusto(db, ctx.clinicaId, Math.round((custoDoUso(MODELO_GRUPO, r.usage) ?? 0) * 1_000_000), { tipo: "outro", modelo: MODELO_GRUPO, entrada: tokensLidos(r.usage), saida: tokensEscritos(r.usage) });
    return lerPedidoJson(r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
  };
}

/**
 * A resposta para o grupo, ou null se a mensagem não é um pedido de reserva (o grupo segue normal).
 * `teste` = o grupo simulado do painel: grava reserva de TESTE.
 */
export async function reservaDoGrupo(db: Db, clinicaId: string, texto: string, o: { agora: Date; teste?: boolean; autor?: string | null; ler?: LerReserva }): Promise<string | null> {
  if (!pareceReserva(texto)) return null;
  const [c] = await db.select({ nome: clinicas.nome, fuso: clinicaIa.agendaFuso }).from(clinicas).leftJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id)).where(eq(clinicas.id, clinicaId));
  const fuso = c?.fuso ?? undefined;
  const hoje = diaDe(o.agora, fuso);
  const ler = o.ler ?? criarLerReserva(db);
  const p = await ler(texto, { hoje, semana: DIAS_SEMANA[new Date(`${hoje}T12:00:00Z`).getUTCDay()], clinicaId }).catch((e) => {
    console.error("[reserva no grupo]", e instanceof Error ? e.message : e);
    return null;
  });
  if (!p || !p.eReserva) return null;

  const falta = [!p.dia && "o dia", !p.pessoas && "quantas pessoas", !p.nome && "o nome"].filter(Boolean) as string[];
  if (falta.length) {
    return `✋ Para fazer a reserva, faltou ${falta.join(", ").replace(/, ([^,]*)$/, " e $1")}. Manda de novo com tudo numa mensagem só (dia, pessoas e nome; horário e telefone, se tiver).`;
  }
  const dia = p.dia as string;
  const cfg = await lerConfigReservas(db, clinicaId);
  const obs = [p.obs];
  let hora = p.hora;
  if (!hora) {
    hora = cfg.dias[new Date(`${p.dia}T12:00:00Z`).getUTCDay()]?.abre ?? "19:00";
    obs.push("horário a confirmar");
  }
  const inicio = lerInicio(`${p.dia} ${hora}`, fuso);
  if (!inicio) return "✋ Não entendi o dia e o horário. Manda de novo, por exemplo: *mesa pra 4, sexta 20h, nome Carla*.";
  if (inicio.getTime() < o.agora.getTime() - 30 * 60_000) return `✋ ${dia.slice(8)}/${dia.slice(5, 7)} às ${hora} já passou. Confere o dia e manda de novo.`;
  const nome = p.nome!;
  const [ja] = await db
    .select({ id: reservas.id })
    .from(reservas)
    .where(and(eq(reservas.clinicaId, clinicaId), eq(reservas.nome, nome), eq(reservas.inicio, inicio), ne(reservas.status, "cancelada"), eq(reservas.teste, !!o.teste)));
  if (ja) return `✅ Essa reserva já estava feita: *${nome}*, ${dia.slice(8)}/${dia.slice(5, 7)} às ${hora}. Não fiz outra.`;

  const r = await criarReserva(
    db,
    clinicaId,
    { inicio, pessoas: p.pessoas!, nome, telefone: p.telefone ?? "", obs: obs.filter(Boolean).join(" · "), origem: "grupo", forcar: true, semAviso: true, teste: !!o.teste },
    { agora: o.agora },
  );
  const { de, ate } = limitesDoDia(diaDe(r.inicio, fuso), fuso);
  const ocupados = (await ocupacaoPorDia(db, clinicaId, de, ate, fuso)).get(diaDe(r.inicio, fuso)) ?? 0;
  // quem anotou, numa linha só dela no fim (21/12/2026, pedido do Matheus: "se foi o Flávio, mostra que foi o Flávio")
  const autor = o.autor?.replace(/[*_~`\r\n]/g, "").trim().slice(0, 40);
  const quemAnotou = autor ? `✍️ Anotada por: *${autor}* (neste grupo)` : `✍️ Anotada neste grupo, pelo WhatsApp da ${c?.nome || "empresa"}`;
  const aviso = textoAvisoReserva(dadosDe(r, "nova"), { cliente: c?.nome ?? "", fuso }).replace(/\nFeita neste grupo$/, "");
  const alertas = [
    !r.teste && ocupados > cfg.lugares ? `⚠️ A noite passou da lotação: ${ocupados} de ${cfg.lugares} lugares.` : null,
    horaDe(r.inicio, fuso) === hora && !p.hora ? "⏰ Sem horário na mensagem: anotei no primeiro horário do dia, com \"horário a confirmar\"." : null,
  ].filter(Boolean);
  return [aviso, ...alertas, "", quemAnotou].join("\n");
}
