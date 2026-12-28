import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { lerReais } from "./dinheiro";
import type { Db } from "@/db";
import {
  clinicaIa,
  clinicaRegras,
  clinicas,
  clinicaTelegram,
  clinicaWhatsapp,
  modeloPadrao,
  recursosControle,
} from "@/db/schema";
import { registrarAuditoria } from "./auditoria";

/* Áreas (nichos): editáveis em Configurações → Nichos e categorias (tabela `opcoes`, ver ./opcoes.ts). */

export const STATUS_CLINICA = [
  ["implantacao", "Em implantação"],
  ["ativa", "Ativa"],
  ["pausada", "Pausada"],
] as const satisfies readonly [string, string][];

export const esquemaClinica = z.object({
  nome: z.string().trim().min(2, "Digite o nome da empresa").max(80),
  /** Código de uma área da tabela `opcoes` (conferido ao salvar). */
  nicho: z.string().trim().min(1, "Escolha a área").max(60),
  responsavel: z.string().trim().max(80).optional().transform((v) => v || null),
  telefone: z.string().trim().max(30).optional().transform((v) => v || null),
});
export type DadosClinica = z.input<typeof esquemaClinica>;

export const esquemaAtualizar = esquemaClinica
  .extend({
    status: z.enum(["implantacao", "ativa", "pausada"]),
    /** Mensalidade em reais ("500", "500,00"); campo vazio = sem mensalidade (0); sem o campo = não muda. */
    mensalidadeReais: z.string().trim().optional(),
    /** Implantação, paga uma vez só (28/12/2026): mesmas regras da mensalidade. */
    implantacaoReais: z.string().trim().optional(),
    /** Dia em que a implantação foi paga; vazio = a receber. */
    implantacaoPagaEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data da implantação inválida (use o calendário).").optional().or(z.literal("").transform(() => undefined)),
  })
  .transform(({ mensalidadeReais, implantacaoReais, implantacaoPagaEm, ...resto }) => {
    const centavos = (campo: string, nome: string, v: string | undefined) => {
      if (v === undefined) return undefined;
      const valor = lerReais(v) ?? 0;
      if (Number.isNaN(valor) || valor < 0 || valor > 1_000_000) throw new z.ZodError([{ code: "custom", path: [campo], message: `${nome} inválida (ex.: 500,00).`, input: v }]);
      return Math.round(valor * 100);
    };
    const mensalidadeCentavos = centavos("mensalidadeReais", "Mensalidade", mensalidadeReais);
    const implantacao = centavos("implantacaoReais", "Implantação", implantacaoReais);
    return {
      dados: { ...resto, ...(mensalidadeCentavos === undefined ? {} : { mensalidadeCentavos }) },
      implantacao: implantacao === undefined ? null : { centavos: implantacao, pagaEm: implantacaoPagaEm ?? null },
    };
  });

const TAM_MAX = 40;

/** Nome → identificador simples e único (usado no nome da instância do WhatsApp). */
export function gerarSlug(nome: string, existentes: string[]): string {
  const base =
    nome
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, TAM_MAX)
      .replace(/-+$/, "") || "clinica";
  const usados = new Set(existentes);
  if (!usados.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidato = `${base.slice(0, TAM_MAX - String(n).length - 1)}-${n}`;
    if (!usados.has(candidato)) return candidato;
  }
}

export async function criarClinica(
  db: Db,
  adminId: string | null,
  dados: DadosClinica,
  extra: { numeroEsperado?: string | null } = {},
) {
  const parsed = esquemaClinica.parse(dados);
  // área desconhecida (ex.: removida) cai na primeira da lista
  const d = { ...parsed, nicho: await (await import("./opcoes")).areaValida(db, parsed.nicho) };
  // slugs já usados + nomes de instância do Controle (syn-teste → "teste"), para nunca colidir
  const [usados, doControle] = await Promise.all([
    db.select({ s: clinicas.slug }).from(clinicas),
    db.select({ i: recursosControle.instancia }).from(recursosControle),
  ]);
  const reservados = ["teste", ...doControle.flatMap((r) => (r.i?.startsWith("syn-") ? [r.i.slice(4)] : []))];
  const slug = gerarSlug(d.nome, [...usados.map((r) => r.s), ...reservados]);
  const [modelo] = await db.select().from(modeloPadrao).where(eq(modeloPadrao.id, 1));
  const id = await db.transaction(async (tx) => {
    const [c] = await tx
      .insert(clinicas)
      .values({ ...d, slug })
      .returning({ id: clinicas.id });
    await tx.insert(clinicaWhatsapp).values({ clinicaId: c.id, numeroEsperado: extra.numeroEsperado ?? null });
    await tx.insert(clinicaTelegram).values({ clinicaId: c.id });
    // Modelo padrão (Controle): prompt, modelo, limite, horários, pausa e mensagens iniciais
    await tx.insert(clinicaIa).values({
      clinicaId: c.id,
      ...(modelo ? { prompt: modelo.prompt, modelo: modelo.modeloIa, limiteMensalCentavos: modelo.limiteMensalCentavos } : {}),
    });
    await tx.insert(clinicaRegras).values({
      clinicaId: c.id,
      ...(modelo ? { horarios: modelo.horarios, pausaHumanaMinutos: modelo.pausaHumanaMinutos, mensagens: modelo.mensagens } : {}),
    });
    return c.id;
  });
  await registrarAuditoria(db, {
    adminId, acao: "clinica.criar", alvo: id, depois: { ...d, slug, numero: extra.numeroEsperado ?? null }, sucesso: true,
  });
  return id;
}

export async function listarClinicas(db: Db) {
  const linhas = await db
    .select({
      id: clinicas.id,
      nome: clinicas.nome,
      nicho: clinicas.nicho,
      status: clinicas.status,
      plano: clinicas.plano,
      whatsapp: clinicaWhatsapp.status,
      chatId: clinicaTelegram.chatId,
      ia: clinicaIa.ligada,
      modo: clinicaIa.modoResposta,
      foto: clinicaWhatsapp.foto,
      numeroWhatsapp: clinicaWhatsapp.numero,
      responsavel: clinicas.responsavel,
      telefone: clinicas.telefone,
      mensalidade: clinicas.mensalidadeCentavos,
      criadaEm: clinicas.criadaEm,
      ordem: clinicas.ordem,
    })
    .from(clinicas)
    .leftJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .leftJoin(clinicaTelegram, eq(clinicaTelegram.clinicaId, clinicas.id))
    .leftJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id))
    .where(isNull(clinicas.excluidaEm))
    .orderBy(asc(clinicas.nome));
  return linhas.map(({ chatId, ...l }) => ({
    ...l,
    whatsapp: l.whatsapp ?? "sem_instancia",
    telegram: !!chatId,
    ia: !!l.ia,
    modo: l.modo ?? "desligado",
  }));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function obterClinica(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [l] = await db
    .select({
      clinica: clinicas,
      whatsapp: clinicaWhatsapp,
      telegram: clinicaTelegram,
      ia: clinicaIa,
      regras: clinicaRegras,
    })
    .from(clinicas)
    .innerJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .innerJoin(clinicaTelegram, eq(clinicaTelegram.clinicaId, clinicas.id))
    .innerJoin(clinicaIa, eq(clinicaIa.clinicaId, clinicas.id))
    .innerJoin(clinicaRegras, eq(clinicaRegras.clinicaId, clinicas.id))
    .where(and(eq(clinicas.id, id), isNull(clinicas.excluidaEm)));
  if (!l) return null;
  return { ...l.clinica, whatsapp: l.whatsapp, telegram: l.telegram, ia: l.ia, regras: l.regras };
}
export type Clinica = NonNullable<Awaited<ReturnType<typeof obterClinica>>>;

export async function atualizarClinica(
  db: Db,
  adminId: string | null,
  id: string,
  dados: z.input<typeof esquemaAtualizar>,
) {
  const { dados: d, implantacao } = esquemaAtualizar.parse(dados);
  const [antes] = await db.select().from(clinicas).where(eq(clinicas.id, id));
  if (!antes) throw new Error("Cliente não encontrado");
  if (d.nicho !== antes.nicho && (await (await import("./opcoes")).areaValida(db, d.nicho)) !== d.nicho) {
    throw new z.ZodError([{ code: "custom", path: ["nicho"], message: "Essa área não existe mais. Escolha outra.", input: d.nicho }]);
  }
  const { lerImplantacao, salvarImplantacao } = await import("./financeiro-clinica");
  const { gerarMensalidades, mesDe } = await import("./financeiro");
  const hoje = new Date();
  if (implantacao?.pagaEm && implantacao.pagaEm > new Date(hoje.getTime() - 3 * 3600_000).toISOString().slice(0, 10))
    throw new z.ZodError([{ code: "custom", path: ["implantacaoPagaEm"], message: "A implantação não pode ter sido paga num dia que ainda não chegou. Deixe vazio enquanto está a receber.", input: implantacao.pagaEm }]);
  const implantacaoAntes = await lerImplantacao(db, id);
  await db.transaction(async (tx) => {
    await tx.update(clinicas).set(d).where(eq(clinicas.id, id));
    if (implantacao) await salvarImplantacao(tx as unknown as Db, id, d.nome, implantacao, hoje);
    // o Dashboard já fica certo: cria, muda ou tira a mensalidade deste mês (28/12/2026)
    await gerarMensalidades(tx as unknown as Db, mesDe(hoje));
  });
  await registrarAuditoria(db, {
    adminId,
    acao: "clinica.atualizar",
    alvo: id,
    antes: {
      nome: antes.nome, nicho: antes.nicho, responsavel: antes.responsavel,
      telefone: antes.telefone, status: antes.status, mensalidadeCentavos: antes.mensalidadeCentavos,
      ...(implantacao ? { implantacaoCentavos: implantacaoAntes?.valor ?? 0, implantacaoPagaEm: implantacaoAntes?.pagoEm ?? null } : {}),
    },
    depois: { ...d, ...(implantacao ? { implantacaoCentavos: implantacao.centavos, implantacaoPagaEm: implantacao.pagaEm } : {}) },
    sucesso: true,
  });
}

/* Excluir clínica: lixeira + desmontagem lá fora, em ./orquestracao.ts (mandarParaLixeira, apagarDeVez). */

export type ClinicaDaLista = Awaited<ReturnType<typeof listarClinicas>>[number];

export type FiltroClinicas = {
  busca?: string;
  status?: string;
  nicho?: string;
  whatsapp?: string; // conectado | desconectado | sem
  ia?: string; // ligada | desligada
  ordem?: string; // nome | novas | mensalidade
};

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Busca (nome, responsável, telefones), filtros e ordem da lista de clínicas. */
export function filtrarClinicas(lista: ClinicaDaLista[], f: FiltroClinicas): ClinicaDaLista[] {
  const termo = semAcento(f.busca?.trim() ?? "");
  const r = lista.filter((c) => {
    if (termo) {
      // busca inteligente (03/12/2026): nome, responsável, nicho, situação, plano, valor e telefones;
      // várias palavras em qualquer ordem ("estetica 299", "pro sorocaba")
      const valor = c.mensalidade ? `${(c.mensalidade / 100).toFixed(2)} ${(c.mensalidade / 100).toFixed(2).replace(".", ",")} ${Math.round(c.mensalidade / 100)}` : "";
      const texto = semAcento([c.nome, c.responsavel ?? "", c.nicho ?? "", c.status, c.plano ?? "", valor].join(" "));
      const fones = `${c.telefone ?? ""} ${c.numeroWhatsapp ?? ""}`.replace(/\D/g, "");
      const bate = termo.split(/\s+/).every((p) => texto.includes(p) || (p.replace(/\D/g, "").length >= 3 && fones.includes(p.replace(/\D/g, ""))));
      if (!bate) return false;
    }
    if (f.status && c.status !== f.status) return false;
    if (f.nicho && c.nicho !== f.nicho) return false;
    if (f.whatsapp === "conectado" && c.whatsapp !== "conectado") return false;
    if (f.whatsapp === "desconectado" && !["desconectado", "conectando"].includes(c.whatsapp)) return false;
    if (f.whatsapp === "sem" && c.whatsapp !== "sem_instancia") return false;
    if (f.ia === "ligada" && !c.ia) return false;
    if (f.ia === "desligada" && c.ia) return false;
    return true;
  });
  if (f.ordem === "novas") r.sort((a, b) => b.criadaEm.getTime() - a.criadaEm.getTime());
  else if (f.ordem === "mensalidade") r.sort((a, b) => b.mensalidade - a.mensalidade);
  else if (f.ordem === "nome") r.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  // padrão: a ordem arrastada pelos sócios (quem não foi arrastado vem depois, por nome)
  else r.sort((a, b) => (a.ordem ?? Infinity) - (b.ordem ?? Infinity) || a.nome.localeCompare(b.nome, "pt-BR"));
  return r;
}

/** Salva a ordem arrastada em Clientes (ids na ordem nova). Vale para todos, ao vivo. */
export async function salvarOrdemClinicas(db: Db, adminId: string | null, ids: string[]) {
  if (!Array.isArray(ids) || ids.some((i) => !UUID.test(i))) throw new Error("Ordem inválida.");
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries()) await tx.update(clinicas).set({ ordem: i }).where(eq(clinicas.id, id));
  });
  await registrarAuditoria(db, { adminId, acao: "clinicas.ordem", depois: { ids }, sucesso: true });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}
