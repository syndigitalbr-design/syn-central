import { and, desc, eq, min, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { contatos, conversas, eventos, mensagens } from "@/db/schema";

/**
 * QUEM É A PESSOA (10/12/2026, pedido do Matheus: "se o nome já está salvo, é só a IA LER; perguntar o
 * nome de quem já é cliente espanta"). O SISTEMA junta o que sabe; a IA só usa com naturalidade.
 *
 * Nome, do mais confiável para o menos:
 *  1. o nome que a própria pessoa deu ao marcar um horário (fica no agendamento);
 *  2. o nome do WhatsApp dela, se parece nome de gente (não "Loja X", "🌸", número…).
 * Obs.: o WhatsApp conectado (Evolution) não entrega o nome salvo na agenda do celular da clínica.
 *
 * Histórico: atendimentos que já aconteceram (agendamentos passados, não cancelados) e conversas antes desta.
 */
export type FichaContato = {
  nomeConfirmado: string | null;
  nomeWhatsapp: string | null;
  nomeWhatsappParece: boolean;
  atendimentos: number;
  ultimoAtendimento: { em: Date; servico: string | null } | null;
  conversasAntes: number;
  primeiroContato: Date | null;
};

const PALAVRAS_DE_EMPRESA = /\b(loja|store|shop|oficial|ltda|me|eireli|delivery|imóveis|imoveis|clínica|clinica|studio|estúdio|salão|salao|bar|restaurante|vendas|atendimento|suporte|empresa|comercial|distribuidora)\b/i;

/** "Maria", "João Pedro Silva" → sim. "🌸", "Loja da Ana", "11 9999", "~", "." → não. */
export function pareceNome(t: string | null | undefined): boolean {
  const s = (t ?? "").trim();
  if (s.length < 2 || s.length > 40) return false;
  if (/[\d@#_/\\|]/.test(s)) return false;
  if (PALAVRAS_DE_EMPRESA.test(s)) return false;
  const letras = s.replace(/[^\p{L}]/gu, "");
  if (letras.length < 2 || letras.length < s.replace(/\s/g, "").length * 0.8) return false;
  return s.split(/\s+/).length <= 5;
}

export async function fichaDoContato(db: Db, clinicaId: string, contatoId: string, conversaAtualId: string | null, agora: Date): Promise<FichaContato> {
  const [ct] = await db.select({ nome: contatos.nome }).from(contatos).where(and(eq(contatos.id, contatoId), eq(contatos.clinicaId, clinicaId)));
  const ags = await db
    .select({ dados: eventos.dados, criadoEm: eventos.criadoEm })
    .from(eventos)
    .innerJoin(conversas, eq(conversas.id, eventos.conversaId))
    .where(and(eq(eventos.clinicaId, clinicaId), eq(eventos.tipo, "agendamento"), eq(conversas.contatoId, contatoId)))
    .orderBy(desc(eventos.criadoEm));
  let nomeConfirmado: string | null = null;
  const passados: { em: Date; servico: string | null }[] = [];
  for (const a of ags) {
    const d = (a.dados ?? {}) as { nome?: unknown; inicio?: unknown; servico?: unknown; cancelado?: unknown };
    if (!nomeConfirmado && typeof d.nome === "string" && d.nome.trim()) nomeConfirmado = d.nome.trim().slice(0, 80);
    const inicio = typeof d.inicio === "string" ? new Date(d.inicio) : null;
    if (inicio && !Number.isNaN(inicio.getTime()) && inicio <= agora && !d.cancelado) passados.push({ em: inicio, servico: typeof d.servico === "string" ? d.servico : null });
  }
  passados.sort((a, b) => b.em.getTime() - a.em.getTime());
  const antes = await db
    .select({ id: conversas.id, primeira: min(mensagens.criadaEm) })
    .from(conversas)
    .innerJoin(mensagens, eq(mensagens.conversaId, conversas.id))
    .where(and(eq(conversas.contatoId, contatoId), eq(conversas.clinicaId, clinicaId), ...(conversaAtualId ? [ne(conversas.id, conversaAtualId)] : [])))
    .groupBy(conversas.id);
  const primeiras = antes.map((x) => (x.primeira ? new Date(x.primeira) : null)).filter((x): x is Date => !!x);
  const nomeWhatsapp = ct?.nome?.trim() || null;
  return {
    nomeConfirmado,
    nomeWhatsapp,
    nomeWhatsappParece: pareceNome(nomeWhatsapp),
    atendimentos: passados.length,
    ultimoAtendimento: passados[0] ?? null,
    conversasAntes: antes.length,
    primeiroContato: primeiras.length ? new Date(Math.min(...primeiras.map((d) => d.getTime()))) : null,
  };
}

const data = (d: Date, fuso = "America/Sao_Paulo") => d.toLocaleDateString("pt-BR", { timeZone: fuso, day: "2-digit", month: "2-digit", year: "numeric" });
const primeiroNome = (n: string) => n.split(/\s+/)[0];

/** O bloco que vai para a IA. Sempre tem a regra de não perguntar o que já se sabe. */
export function blocoDoContato(f: FichaContato, fuso?: string): string {
  const L = ["Sobre a pessoa desta conversa (o sistema já sabe; use com naturalidade e NUNCA diga de onde veio a informação nem que existe um cadastro):"];
  if (f.nomeConfirmado) {
    L.push(`- Nome: ${f.nomeConfirmado} (ela mesma informou antes). Chame de ${primeiroNome(f.nomeConfirmado)}. NÃO pergunte o nome. Para marcar horário, use este nome sem perguntar de novo.`);
  } else if (f.nomeWhatsapp && f.nomeWhatsappParece) {
    L.push(`- Nome: ${f.nomeWhatsapp} (o nome do WhatsApp dela). Chame de ${primeiroNome(f.nomeWhatsapp)} com naturalidade. NÃO pergunte "qual é o seu nome?". Só se for marcar horário e precisar do nome completo, pergunte de leve ("em nome de quem eu deixo?").`);
  } else if (f.nomeWhatsapp) {
    L.push(`- No WhatsApp aparece "${f.nomeWhatsapp}" (parece apelido ou nome de empresa: não chame assim). Se precisar do nome, pergunte de leve, sem cara de cadastro, de preferência só na hora de marcar.`);
  } else {
    L.push("- Nome ainda não conhecido. Se precisar, pergunte de leve, sem cara de cadastro, de preferência só na hora de marcar.");
  }
  if (f.atendimentos > 0) {
    const u = f.ultimoAtendimento!;
    L.push(`- JÁ É CLIENTE: ${f.atendimentos} ${f.atendimentos === 1 ? "atendimento" : "atendimentos"}, o último em ${data(u.em, fuso)}${u.servico ? ` (${u.servico})` : ""}. Trate como alguém que já conhece a empresa e é bem-vindo de volta; não explique tudo do zero.`);
  } else if (f.conversasAntes > 0) {
    L.push(`- Já conversou com a empresa antes${f.primeiroContato ? ` (desde ${data(f.primeiroContato, fuso)})` : ""}, mas ainda não tem atendimento registrado.`);
  } else {
    L.push("- Primeira conversa com a empresa.");
  }
  return L.join("\n");
}
