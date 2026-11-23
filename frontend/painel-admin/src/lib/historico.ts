import { desc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, auditoria } from "@/db/schema";

/**
 * Histórico dentro de cada clínica (item K da lista A–L): tudo o que a Auditoria registrou
 * com a clínica como alvo, com quem fez, quando e o que mudou (antes → depois).
 */
export const LIMITE_HISTORICO = 200;

const NOMES: Record<string, string> = {
  nome: "Nome",
  nicho: "Área",
  responsavel: "Responsável",
  telefone: "Telefone",
  status: "Situação",
  mensalidadeCentavos: "Mensalidade",
  chatId: "Chat do Telegram",
  link: "Link do grupo",
  prompt: "Prompt",
  modelo: "Modelo",
  limiteMensalCentavos: "Limite mensal (US$)",
  modo: "Modo de resposta",
  mensagem: "Mensagem de teste",
  numeros: "Números de teste",
  pausaHumanaMinutos: "Pausa para humano (min)",
  numerosIgnorados: "Números ignorados",
  horarios: "Horários",
  dia: "Dia do vencimento",
  instancia: "Instância",
  numero: "WhatsApp da empresa",
};

const reais = (c: unknown) => (typeof c === "number" ? `R$ ${(c / 100).toFixed(2).replace(".", ",")}` : String(c));

function mostrar(campo: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "vazio";
  if (/Centavos$/.test(campo)) return reais(v);
  if (typeof v === "string") return v.length > 60 ? `${v.slice(0, 57)}…` : v;
  if (Array.isArray(v)) return v.length ? v.join(", ") : "vazio";
  if (typeof v === "object") return "alterado";
  return String(v);
}

/** "Nome: Bella → Bella Centro". Só campos que mudaram e que têm nome conhecido (nunca segredos). */
export function oQueMudou(antes: unknown, depois: unknown): string[] {
  const a = (antes && typeof antes === "object" ? antes : {}) as Record<string, unknown>;
  const d = (depois && typeof depois === "object" ? depois : {}) as Record<string, unknown>;
  const linhas: string[] = [];
  for (const campo of Object.keys(d)) {
    if (!NOMES[campo]) continue;
    const de = a[campo];
    const para = d[campo];
    if (JSON.stringify(de) === JSON.stringify(para)) continue;
    linhas.push(campo in a ? `${NOMES[campo]}: ${mostrar(campo, de)} → ${mostrar(campo, para)}` : `${NOMES[campo]}: ${mostrar(campo, para)}`);
  }
  return linhas.slice(0, 8);
}

export async function historicoDaClinica(db: Db, clinicaId: string) {
  const linhas = await db
    .select({
      id: auditoria.id,
      acao: auditoria.acao,
      sucesso: auditoria.sucesso,
      antes: auditoria.antes,
      depois: auditoria.depois,
      criadoEm: auditoria.criadoEm,
      quem: admins.nome,
    })
    .from(auditoria)
    .leftJoin(admins, eq(admins.id, auditoria.adminId))
    .where(eq(auditoria.alvo, clinicaId))
    .orderBy(desc(auditoria.criadoEm))
    .limit(LIMITE_HISTORICO);
  return linhas.map(({ antes, depois, ...l }) => ({ ...l, mudancas: oQueMudou(antes, depois) }));
}
