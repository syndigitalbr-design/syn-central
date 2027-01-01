import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaAgenda, type BloqueioAgenda, type DataEspecial } from "@/db/schema";

/**
 * DATAS ESPECIAIS (24/12/2026, pedido do Breno para a Rock's Pizza Bar). O dono do negócio muda UM
 * dia, sem mexer no padrão nem no prompt:
 *  - "abre": abre num dia que normalmente fecha (ex.: "segunda 28/12, das 18h30 às 23h");
 *  - "evento": uma promoção a mais naquele dia (ex.: "happy hour na terça e na quarta").
 *  - "fechado" (31/12/2026): não abre nesse dia, para NADA. O sistema recusa reserva de mesa e horário na
 *    agenda, e a IA recebe o aviso junto da data de hoje (avisoFechado). Vale mais que "abre" e "evento".
 * O padrão (o que está no prompt) continua valendo em todos os outros dias. A IA recebe a lista num
 * bloco DEPOIS do prompt (blocoDatasEspeciais), e os dias "abre" com horário também ganham horários
 * livres na agenda real (aberturasDoDia). O painel do cliente e o admin editam a mesma lista.
 */
export type { DataEspecial };

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const texto = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
export const MAX_DATAS = 60;
const NOMES_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** "2026-12-28" → "segunda, 28/12/2026". */
export function dataLegivel(data: string) {
  const [a, m, d] = data.split("-").map(Number);
  return `${NOMES_DIA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${a}`;
}

/** Confere e limpa o que veio da tela. Tira as datas que já passaram (antes de `hoje`). */
export function limparDatas(bruto: unknown, hoje: string): DataEspecial[] {
  const lista = (Array.isArray(bruto) ? bruto : []) as Record<string, unknown>[];
  const vistos = new Set<string>();
  return lista
    .map((d): DataEspecial => {
      const tipo = d.tipo === "evento" || d.tipo === "fechado" ? d.tipo : "abre";
      let das = texto(d.das, 5);
      let ate = texto(d.ate, 5);
      if (tipo === "fechado") das = ate = "";
      if (!HORA.test(das)) das = "";
      if (!HORA.test(ate)) ate = "";
      return { tipo, data: texto(d.data, 10), nome: tipo === "evento" ? texto(d.nome, 60) || "Happy hour" : "", das, ate, obs: texto(d.obs, 160) };
    })
    .filter((d) => DATA.test(d.data) && d.data >= hoje)
    .filter((d) => {
      // a mesma coisa duas vezes no mesmo dia não ajuda a IA
      const chave = `${d.tipo}|${d.data}|${d.nome.toLowerCase()}`;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    })
    .sort((a, b) => a.data.localeCompare(b.data) || a.tipo.localeCompare(b.tipo))
    .slice(0, MAX_DATAS);
}

const faixa = (d: DataEspecial) => (d.das && d.ate ? `das ${d.das} às ${d.ate}` : d.das ? `a partir das ${d.das}` : d.ate ? `até as ${d.ate}` : "");

/** O que a IA recebe ("" = nada daqui para a frente). Vai DEPOIS do prompt, para valer mais que ele nesses dias. */
export function blocoDatasEspeciais(lista: DataEspecial[], hoje: string): string {
  const futuras = lista.filter((d) => d.data >= hoje);
  if (!futuras.length) return "";
  const fechados = futuras.filter((d) => d.tipo === "fechado");
  const naoFechou = (d: DataEspecial) => !fechados.some((f) => f.data === d.data);
  const abre = futuras.filter((d) => d.tipo === "abre" && naoFechou(d));
  const eventos = futuras.filter((d) => d.tipo === "evento" && naoFechou(d));
  const linhas = [
    "DATAS ESPECIAIS (cadastradas pela própria empresa no painel; valem mais que as instruções acima, mas SÓ nas datas listadas):",
  ];
  if (fechados.length) {
    linhas.push("Dias em que a empresa está FECHADA PARA TUDO (não atende no local, não recebe pedido, não faz entrega nem retirada, não tem reserva nem horário). Não ofereça nem aceite nada para esses dias, mesmo que as instruções digam que ela abre nesse dia da semana. Você continua tirando dúvidas e pode combinar outro dia:");
    for (const d of fechados) linhas.push(`- ${dataLegivel(d.data)}: FECHADO${d.obs ? `. ${d.obs}` : ""}`);
  }
  if (abre.length) {
    linhas.push("Dias em que a empresa ABRE, mesmo sendo um dia em que normalmente fecha:");
    for (const d of abre) {
      const h = faixa(d);
      linhas.push(`- ${dataLegivel(d.data)}: aberto${h ? `, ${h}` : " (horário não informado: se perguntarem, diga que a equipe confirma o horário)"}${d.obs ? `. ${d.obs}` : ""}`);
    }
  }
  if (eventos.length) {
    linhas.push("Promoções e eventos A MAIS nestes dias (as condições, preços e descontos são os mesmos já descritos nas instruções para esse nome; os dias de sempre continuam valendo):");
    for (const d of eventos) {
      const h = faixa(d);
      linhas.push(`- ${dataLegivel(d.data)}: ${d.nome}${h ? `, ${h}` : " (no mesmo horário de sempre dele)"}${d.obs ? `. ${d.obs}` : ""}`);
    }
  }
  linhas.push("Em qualquer outra data, siga o horário e os dias normais das instruções. Não diga que estas datas mudaram o padrão.");
  return linhas.join("\n");
}

/**
 * HOJE fechado: vai junto da data e hora de agora, no fim do pedido, para a IA não usar o horário do dia da
 * semana (em 31/12/2026 ela disse "estamos abertos" com a regra escrita só no meio do prompt). "" = hoje não está fechado.
 */
export function avisoFechado(lista: DataEspecial[], hoje: string): string {
  const fechados = new Set(lista.filter((d) => d.tipo === "fechado").map((d) => d.data));
  if (!fechados.has(hoje)) return "";
  let volta = hoje;
  while (fechados.has(volta)) volta = new Date(Date.parse(`${volta}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return `HOJE (${dataLegivel(hoje)}) A EMPRESA ESTÁ FECHADA, o dia inteiro e para tudo. Se perguntarem se está aberta ou funcionando, a resposta é não. Não diga que abre mais tarde, não aceite nem anote pedido, reserva ou horário para hoje. O primeiro dia que não está marcado como fechado é ${dataLegivel(volta)}: confira nas instruções se ela abre nesse dia da semana e a que horas, e diga o dia e a hora da volta.`;
}

/** Dias sem atendimento da agenda: os da base da agenda mais os "fechado" das datas especiais. */
export function bloqueiosDaAgenda(cfg: { bloqueios: BloqueioAgenda[]; datasEspeciais?: DataEspecial[] }): BloqueioAgenda[] {
  return [...cfg.bloqueios, ...(cfg.datasEspeciais ?? []).filter((d) => d.tipo === "fechado").map((d) => ({ de: d.data, ate: d.data, motivo: d.obs }))];
}

/** Quem já tinha reserva de mesa nos dias fechados ("" = ninguém). Nada é cancelado sozinho: a equipe avisa. */
export async function reservasEmDiaFechado(db: Db, clinicaId: string, lista: DataEspecial[]): Promise<string> {
  const { reservasDoDia } = await import("./reservas");
  const { fusoDoCliente } = await import("./agenda-ia");
  const fuso = await fusoDoCliente(db, clinicaId);
  const partes: string[] = [];
  for (const d of lista.filter((x) => x.tipo === "fechado")) {
    const n = (await reservasDoDia(db, clinicaId, d.data, fuso)).filter((r) => !r.teste && r.status === "confirmada").length;
    if (n) partes.push(`${dataLegivel(d.data)}: ${n === 1 ? "1 reserva" : `${n} reservas`}`);
  }
  return partes.length ? ` Atenção: já há gente marcada em dia fechado (${partes.join("; ")}). Nada foi cancelado: avise essas pessoas.` : "";
}

/** Dias "abre" com horário completo → { "2026-12-28": [["18:30","23:00"]] }, para os horários livres da agenda. */
export function aberturasDoDia(lista: DataEspecial[] | undefined): Record<string, [string, string][]> {
  const r: Record<string, [string, string][]> = {};
  for (const d of lista ?? []) if (d.tipo === "abre" && d.das && d.ate && d.das < d.ate) (r[d.data] ??= []).push([d.das, d.ate]);
  return r;
}

export async function lerDatasEspeciais(db: Db, clinicaId: string): Promise<DataEspecial[]> {
  const [r] = await db.select({ d: clinicaAgenda.datasEspeciais }).from(clinicaAgenda).where(eq(clinicaAgenda.clinicaId, clinicaId));
  return r?.d ?? [];
}

/**
 * Salva a lista (cliente ou admin). `adminId` null = quem salvou foi o próprio cliente. Toda tela
 * aberta (painel do cliente e admin) se atualiza sozinha (avisarTelaMudou).
 */
export async function salvarDatasEspeciais(db: Db, adminId: string | null, clinicaId: string, bruto: unknown, hoje: string, quem: "cliente" | "admin") {
  const datas = limparDatas(bruto, hoje);
  for (const d of datas) if (d.das && d.ate && d.das >= d.ate) throw new Error(`Em ${dataLegivel(d.data)}, o horário de fechar precisa ser depois do de abrir.`);
  for (const d of datas) if (d.tipo === "fechado" && datas.some((x) => x.tipo === "abre" && x.data === d.data)) throw new Error(`${dataLegivel(d.data)} está como aberto e como fechado. Deixe só um dos dois.`);
  const agora = new Date();
  await db
    .insert(clinicaAgenda)
    .values({ clinicaId, datasEspeciais: datas, atualizadoEm: agora })
    .onConflictDoUpdate({ target: clinicaAgenda.clinicaId, set: { datasEspeciais: datas, atualizadoEm: agora } });
  const [{ esquecerAgenda }, { registrarAuditoria }, { avisarTelaMudou }] = await Promise.all([import("./agenda-ia"), import("./auditoria"), import("./ao-vivo")]);
  esquecerAgenda(clinicaId);
  await registrarAuditoria(db, { adminId, acao: "ia.agenda.datas-especiais", alvo: clinicaId, depois: { quem, datas }, sucesso: true });
  avisarTelaMudou();
  return datas;
}

/** Hoje ("AAAA-MM-DD") no fuso do cliente. */
export async function hojeDoCliente(db: Db, clinicaId: string, agora = new Date()) {
  const { fusoDoCliente, fusoMs } = await import("./agenda-ia");
  return new Date(agora.getTime() - fusoMs(await fusoDoCliente(db, clinicaId))).toISOString().slice(0, 10);
}

/**
 * Dias "abre" → janela de RESERVAS de mesa daquele dia (src/lib/reservas.ts). Com horário: do abrir ao
 * fechar desse dia. Sem horário: a janela do 1º dia da semana que aceita reserva.
 */
export function janelasDeReserva(lista: DataEspecial[], dias: ({ abre: string; fecha: string } | null)[]): Record<string, { abre: string; fecha: string }> {
  const padrao = dias.find(Boolean) ?? null;
  const r: Record<string, { abre: string; fecha: string }> = {};
  for (const d of lista) {
    if (d.tipo !== "abre") continue;
    if (d.das && d.ate && d.das < d.ate) r[d.data] = { abre: d.das, fecha: d.ate };
    else if (padrao) r[d.data] = { ...padrao };
  }
  return r;
}
