import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { contatos, crmCliente, crmClienteAtividades, crmClienteEtapas } from "@/db/schema";
import { avisarTelaMudou } from "@/lib/ao-vivo";
import { reaisParaCentavos } from "@/lib/dinheiro";
import { normalizarNumero } from "@/lib/regras";
import { desdeConexao } from "./conexao";

/**
 * CRM DO CLIENTE (28/11/2026; completo em 29/11/2026): funil com etapas da própria empresa, ficha com
 * valor, interesse, origem, responsável, etiquetas e motivo de perda, tarefas com vencimento e
 * histórico. Entram TODOS os contatos do WhatsApp (grupos não) e os criados à mão. A clínica vem
 * sempre da sessão: contato de outra clínica nunca é lido nem alterado.
 */
export type TipoEtapa = "aberta" | "ganho" | "perdido";
export type Etapa = { chave: string; nome: string; tipo: TipoEtapa };
export const ETAPAS_PADRAO: Etapa[] = [
  { chave: "novo", nome: "Novos contatos", tipo: "aberta" },
  { chave: "conversando", nome: "Em conversa", tipo: "aberta" },
  { chave: "agendado", nome: "Agendado", tipo: "aberta" },
  { chave: "cliente", nome: "Virou cliente", tipo: "ganho" },
  { chave: "perdido", nome: "Perdido", tipo: "perdido" },
];
export const MAX_ETAPAS = 10;

// ── etapas ──
export async function etapasDoCliente(db: Db, clinicaId: string): Promise<Etapa[]> {
  const l = await db
    .select({ chave: crmClienteEtapas.chave, nome: crmClienteEtapas.nome, tipo: crmClienteEtapas.tipo })
    .from(crmClienteEtapas)
    .where(eq(crmClienteEtapas.clinicaId, clinicaId))
    .orderBy(asc(crmClienteEtapas.ordem));
  return l.length ? l : ETAPAS_PADRAO;
}

/**
 * Salva o funil inteiro, na ordem. Sempre há uma etapa aberta no começo, exatamente uma de ganho e
 * uma de perda. Quem estava numa etapa apagada volta para a primeira (nenhum contato some).
 */
export async function salvarEtapas(db: Db, clinicaId: string, novas: { chave?: string; nome: string; tipo: TipoEtapa }[]) {
  const lista = novas.map((e) => ({ ...e, nome: e.nome.trim() })).filter((e) => e.nome);
  if (lista.length > MAX_ETAPAS) throw new Error(`O funil pode ter no máximo ${MAX_ETAPAS} etapas.`);
  if (lista.some((e) => e.nome.length > 30)) throw new Error("O nome da etapa pode ter no máximo 30 letras.");
  if (new Set(lista.map((e) => e.nome.toLowerCase())).size !== lista.length) throw new Error("Duas etapas estão com o mesmo nome.");
  if (lista.filter((e) => e.tipo === "ganho").length !== 1 || lista.filter((e) => e.tipo === "perdido").length !== 1) {
    throw new Error("O funil precisa de uma etapa de venda feita e uma de perdido.");
  }
  if (lista[0].tipo !== "aberta") throw new Error("A primeira etapa é a dos contatos novos.");
  const atuais = new Set((await etapasDoCliente(db, clinicaId)).map((e) => e.chave));
  const usadas = new Set<string>();
  const finais = lista.map((e, i) => {
    let chave = e.chave && atuais.has(e.chave) && !usadas.has(e.chave) ? e.chave : `e${Date.now().toString(36)}${i}`;
    if (i === 0) chave = "novo"; // quem ainda não tem linha no CRM aparece aqui
    usadas.add(chave);
    return { clinicaId, chave, nome: e.nome, tipo: e.tipo, ordem: i };
  });
  if (new Set(finais.map((e) => e.chave)).size !== finais.length) throw new Error("A etapa dos contatos novos precisa ficar em primeiro.");
  await db.transaction(async (tx) => {
    await tx.delete(crmClienteEtapas).where(eq(crmClienteEtapas.clinicaId, clinicaId));
    await tx.insert(crmClienteEtapas).values(finais);
    const ficam = finais.map((e) => e.chave);
    await tx
      .update(crmCliente)
      .set({ etapa: "novo", etapaDesde: new Date() })
      .where(and(eq(crmCliente.clinicaId, clinicaId), sql`${crmCliente.etapa} not in (${sql.join(ficam.map((c) => sql`${c}`), sql`, `)})`));
  });
  avisarTelaMudou();
}

// ── leitura ──
export type FiltroCrm = { busca?: string; etiqueta?: string; responsavel?: string; situacao?: "" | "atrasadas" | "paradas" };

/** Dias sem mudar de etapa para o contato contar como "parado". */
export const DIAS_PARADO = 7;

export async function funilCliente(db: Db, clinicaId: string, filtro: FiltroCrm = {}, hoje = new Date()) {
  const etapas = await etapasDoCliente(db, clinicaId);
  const chaves = new Set(etapas.map((e) => e.chave));
  const tipoDe = new Map(etapas.map((e) => [e.chave, e.tipo]));
  const diaHoje = new Date(hoje.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
  // só o WhatsApp atual (04/12/2026): contato sem nada depois da conexão fica de fora (continua no banco)
  const conectado = await desdeConexao(db, clinicaId);
  const [linhas, tarefas] = await Promise.all([
    db
      .select({
        id: contatos.id,
        nome: contatos.nome,
        telefone: contatos.telefone,
        foto: contatos.foto,
        desde: contatos.criadoEm,
        crm: crmCliente,
        ultimaEm: sql<Date | null>`(select max(m.criada_em) from mensagens m join conversas c on c.id = m.conversa_id where c.contato_id = "contatos"."id")`.mapWith((v) => (v ? new Date(v) : null)),
      })
      .from(contatos)
      .leftJoin(crmCliente, eq(crmCliente.contatoId, contatos.id))
      .where(and(eq(contatos.clinicaId, clinicaId), sql`${contatos.telefone} not like '%@g.us'`)),
    db
      .select({ contatoId: crmClienteAtividades.contatoId, venceEm: crmClienteAtividades.venceEm })
      .from(crmClienteAtividades)
      .where(and(eq(crmClienteAtividades.clinicaId, clinicaId), eq(crmClienteAtividades.tipo, "tarefa"), isNull(crmClienteAtividades.feitaEm))),
  ]);
  const todos = linhas
    .filter((l) => !conectado || l.desde >= conectado || (l.ultimaEm && l.ultimaEm >= conectado))
    .map((l) => {
      const etapa = l.crm && chaves.has(l.crm.etapa) ? l.crm.etapa : etapas[0].chave;
      const minhas = tarefas.filter((t) => t.contatoId === l.id);
      const datas = [...minhas.map((t) => t.venceEm), l.crm?.proximoContato ?? null].filter((d): d is string => !!d).sort();
      const aberta = tipoDe.get(etapa) === "aberta";
      const desdeEtapa = l.crm?.etapaDesde ?? l.desde;
      return {
        id: l.id,
        nome: l.nome,
        telefone: l.telefone,
        foto: l.foto,
        desde: l.desde,
        ultimaEm: l.ultimaEm,
        etapa,
        valorCentavos: l.crm?.valorCentavos ?? 0,
        notas: l.crm?.notas ?? "",
        proximoContato: l.crm?.proximoContato ?? null,
        interesse: l.crm?.interesse ?? "",
        origem: l.crm?.origem ?? "WhatsApp",
        responsavel: l.crm?.responsavel ?? "",
        email: l.crm?.email ?? "",
        etiquetas: l.crm?.etiquetas ?? [],
        motivoPerda: l.crm?.motivoPerda ?? "",
        tarefasAbertas: minhas.length,
        proxima: datas[0] ?? null,
        atrasada: aberta && !!datas[0] && datas[0] <= diaHoje,
        parado: aberta && hoje.getTime() - desdeEtapa.getTime() > DIAS_PARADO * 86_400_000,
        diasNaEtapa: Math.max(0, Math.floor((hoje.getTime() - desdeEtapa.getTime()) / 86_400_000)),
      };
    })
    .sort((a, b) => (b.ultimaEm?.getTime() ?? b.desde.getTime()) - (a.ultimaEm?.getTime() ?? a.desde.getTime()));

  const termo = (filtro.busca ?? "").trim().toLowerCase();
  const digitos = termo.replace(/\D/g, "");
  const cartoes = todos.filter(
    (x) =>
      (!termo || [x.nome ?? "", x.interesse, x.email, ...x.etiquetas].some((t) => t.toLowerCase().includes(termo)) || (digitos.length >= 3 && x.telefone.includes(digitos))) &&
      (!filtro.etiqueta || x.etiquetas.includes(filtro.etiqueta)) &&
      (!filtro.responsavel || x.responsavel === filtro.responsavel) &&
      (filtro.situacao !== "atrasadas" || x.atrasada) &&
      (filtro.situacao !== "paradas" || x.parado),
  );
  const colunas = etapas.map((e) => {
    const c = cartoes.filter((x) => x.etapa === e.chave);
    return { etapa: e.chave, nome: e.nome, tipo: e.tipo, cartoes: c, valorCentavos: c.reduce((s, x) => s + x.valorCentavos, 0) };
  });
  // os números do topo são sempre da empresa inteira (o filtro só muda o quadro)
  const doTipo = (t: TipoEtapa) => todos.filter((x) => tipoDe.get(x.etapa) === t);
  const ganhos = doTipo("ganho");
  const perdidos = doTipo("perdido");
  const soma = (l: typeof todos) => l.reduce((s, x) => s + x.valorCentavos, 0);
  const motivos = new Map<string, number>();
  for (const x of perdidos) if (x.motivoPerda) motivos.set(x.motivoPerda, (motivos.get(x.motivoPerda) ?? 0) + 1);
  return {
    etapas,
    colunas,
    cartoes,
    total: todos.length,
    emAberto: soma(doTipo("aberta")),
    ganhoCentavos: soma(ganhos),
    ganhos: ganhos.length,
    /** Vendas sem valor preenchido (o painel pede para pôr o valor, nunca mostra "R$ 0,00"). */
    ganhosSemValor: ganhos.filter((x) => !x.valorCentavos).length,
    perdidos: perdidos.length,
    /** % dos negócios decididos (ganhos + perdidos) que viraram clientes (null = nenhum decidido). */
    conversao: ganhos.length + perdidos.length ? Math.round((ganhos.length / (ganhos.length + perdidos.length)) * 100) : null,
    ticketCentavos: ganhos.filter((x) => x.valorCentavos).length ? Math.round(soma(ganhos) / ganhos.filter((x) => x.valorCentavos).length) : null,
    atrasadas: todos.filter((x) => x.atrasada).length,
    paradas: todos.filter((x) => x.parado).length,
    etiquetas: [...new Set(todos.flatMap((x) => x.etiquetas))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    responsaveis: [...new Set(todos.map((x) => x.responsavel).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    motivosPerda: [...motivos].sort((a, b) => b[1] - a[1]),
  };
}
export type CartaoFunil = Awaited<ReturnType<typeof funilCliente>>["cartoes"][number];

/** Histórico do contato (mais novo em cima) e as tarefas abertas (a que vence antes em cima). */
export async function atividadesDoContato(db: Db, clinicaId: string, contatoId: string) {
  const l = await db
    .select()
    .from(crmClienteAtividades)
    .where(and(eq(crmClienteAtividades.clinicaId, clinicaId), eq(crmClienteAtividades.contatoId, contatoId)))
    .orderBy(desc(crmClienteAtividades.criadoEm))
    .limit(200);
  const abertas = l.filter((a) => a.tipo === "tarefa" && !a.feitaEm).sort((a, b) => (a.venceEm ?? "9").localeCompare(b.venceEm ?? "9"));
  return { tarefas: abertas, historico: l.filter((a) => !(a.tipo === "tarefa" && !a.feitaEm)) };
}

// ── escrita ──
async function doCliente(db: Db, clinicaId: string, contatoId: string) {
  const [c] = /^[0-9a-f-]{36}$/i.test(contatoId)
    ? await db.select({ id: contatos.id }).from(contatos).where(and(eq(contatos.id, contatoId), eq(contatos.clinicaId, clinicaId)))
    : [];
  if (!c) throw new Error("Contato não encontrado.");
}

async function gravar(db: Db, clinicaId: string, contatoId: string, d: Partial<typeof crmCliente.$inferInsert>, autor: string) {
  await doCliente(db, clinicaId, contatoId);
  const etapas = await etapasDoCliente(db, clinicaId);
  const [antes] = await db.select({ etapa: crmCliente.etapa }).from(crmCliente).where(eq(crmCliente.contatoId, contatoId));
  const etapaAntes = antes && etapas.some((e) => e.chave === antes.etapa) ? antes.etapa : etapas[0].chave;
  if (d.etapa && !etapas.some((e) => e.chave === d.etapa)) throw new Error("Etapa inválida.");
  const mudou = !!d.etapa && d.etapa !== etapaAntes;
  const extra = mudou ? { etapaDesde: new Date() } : {};
  await db
    .insert(crmCliente)
    .values({ clinicaId, contatoId, ...d, ...extra })
    .onConflictDoUpdate({ target: crmCliente.contatoId, set: { ...d, ...extra, atualizadoEm: new Date() } });
  if (mudou) {
    const nome = (k: string) => etapas.find((e) => e.chave === k)?.nome ?? k;
    await db.insert(crmClienteAtividades).values({ clinicaId, contatoId, tipo: "etapa", texto: `${nome(etapaAntes)} para ${nome(d.etapa!)}`, autor });
  }
  avisarTelaMudou();
}

/** Muda o contato de etapa (arrastar o cartão ou escolher na lista). */
export async function moverNoCrm(db: Db, clinicaId: string, contatoId: string, etapa: string, autor = "") {
  await gravar(db, clinicaId, contatoId, { etapa }, autor);
}

export type DadosCrm = {
  etapa: string;
  valor: string;
  proximoContato: string;
  notas: string;
  interesse?: string;
  origem?: string;
  responsavel?: string;
  email?: string;
  etiquetas?: string;
  motivoPerda?: string;
};
const curto = (v: string | undefined, rotulo: string, max = 80) => {
  const t = (v ?? "").trim();
  if (t.length > max) throw new Error(`${rotulo}: no máximo ${max} letras.`);
  return t;
};
export function lerEtiquetas(texto: string): string[] {
  const l = [...new Set(texto.split(",").map((t) => t.trim()).filter(Boolean))];
  if (l.length > 10) throw new Error("No máximo 10 etiquetas por contato.");
  if (l.some((t) => t.length > 24)) throw new Error("Cada etiqueta pode ter no máximo 24 letras.");
  return l;
}

export async function salvarNoCrm(db: Db, clinicaId: string, contatoId: string, d: DadosCrm, autor = "") {
  if (d.proximoContato && !/^\d{4}-\d{2}-\d{2}$/.test(d.proximoContato)) throw new Error("Data do próximo contato inválida.");
  if (d.notas.length > 5000) throw new Error("Anotações longas demais (máx. 5.000 letras).");
  const email = curto(d.email, "E-mail", 120);
  if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new Error("E-mail inválido.");
  const etapa = (await etapasDoCliente(db, clinicaId)).find((e) => e.chave === d.etapa);
  if (!etapa) throw new Error("Etapa inválida.");
  await gravar(
    db,
    clinicaId,
    contatoId,
    {
      etapa: d.etapa,
      valorCentavos: reaisParaCentavos(d.valor),
      proximoContato: d.proximoContato || null,
      notas: d.notas.trim(),
      ...(d.interesse !== undefined ? { interesse: curto(d.interesse, "Interesse") } : {}),
      ...(d.origem !== undefined ? { origem: curto(d.origem, "Origem", 40) || "WhatsApp" } : {}),
      ...(d.responsavel !== undefined ? { responsavel: curto(d.responsavel, "Responsável", 60) } : {}),
      ...(d.email !== undefined ? { email } : {}),
      ...(d.etiquetas !== undefined ? { etiquetas: lerEtiquetas(d.etiquetas) } : {}),
      // o motivo só faz sentido em negócio perdido
      ...(d.motivoPerda !== undefined ? { motivoPerda: etapa.tipo === "perdido" ? curto(d.motivoPerda, "Motivo") : "" } : {}),
    },
    autor,
  );
}

/** Contato criado à mão (indicação, telefone, balcão). Número repetido é recusado. */
export async function criarContatoCrm(db: Db, clinicaId: string, d: { nome: string; telefone: string; interesse?: string; origem?: string; valor?: string }, autor = "") {
  const nome = curto(d.nome, "Nome", 80);
  if (!nome) throw new Error("Escreva o nome do contato.");
  const numero = normalizarNumero(d.telefone);
  if (!numero) throw new Error("Telefone inválido. Use DDD + número.");
  const valorCentavos = reaisParaCentavos(d.valor);
  const [c] = await db.insert(contatos).values({ clinicaId, telefone: numero, nome }).onConflictDoNothing().returning({ id: contatos.id });
  if (!c) throw new Error("Esse número já está nos seus contatos. Use a busca.");
  await gravar(db, clinicaId, c.id, { interesse: curto(d.interesse, "Interesse"), origem: curto(d.origem, "Origem", 40) || "Indicação", valorCentavos }, autor);
  await db.insert(crmClienteAtividades).values({ clinicaId, contatoId: c.id, tipo: "sistema", texto: "Contato criado no CRM", autor });
  return c.id;
}

export async function anotarNoCrm(db: Db, clinicaId: string, contatoId: string, texto: string, autor = "") {
  await doCliente(db, clinicaId, contatoId);
  const t = texto.trim();
  if (!t) throw new Error("Escreva a anotação.");
  if (t.length > 2000) throw new Error("Anotação longa demais (máx. 2.000 letras).");
  await db.insert(crmClienteAtividades).values({ clinicaId, contatoId, tipo: "nota", texto: t, autor });
  avisarTelaMudou();
}

export async function criarTarefaCrm(db: Db, clinicaId: string, contatoId: string, d: { texto: string; venceEm: string }, autor = "") {
  await doCliente(db, clinicaId, contatoId);
  const t = curto(d.texto, "Tarefa", 160);
  if (!t) throw new Error("Escreva o que precisa ser feito.");
  if (d.venceEm && !/^\d{4}-\d{2}-\d{2}$/.test(d.venceEm)) throw new Error("Data inválida.");
  await db.insert(crmClienteAtividades).values({ clinicaId, contatoId, tipo: "tarefa", texto: t, venceEm: d.venceEm || null, autor });
  avisarTelaMudou();
}

export async function concluirTarefaCrm(db: Db, clinicaId: string, tarefaId: string) {
  const [t] = await db
    .update(crmClienteAtividades)
    .set({ feitaEm: new Date() })
    .where(and(eq(crmClienteAtividades.id, tarefaId), eq(crmClienteAtividades.clinicaId, clinicaId), eq(crmClienteAtividades.tipo, "tarefa")))
    .returning({ id: crmClienteAtividades.id });
  if (!t) throw new Error("Tarefa não encontrada.");
  avisarTelaMudou();
}

/** Todas as tarefas abertas da empresa, com o nome do contato (a que vence antes em cima). */
export function tarefasAbertas(db: Db, clinicaId: string) {
  return db
    .select({ id: crmClienteAtividades.id, texto: crmClienteAtividades.texto, venceEm: crmClienteAtividades.venceEm, contatoId: contatos.id, nome: contatos.nome, telefone: contatos.telefone })
    .from(crmClienteAtividades)
    .innerJoin(contatos, eq(contatos.id, crmClienteAtividades.contatoId))
    .where(and(eq(crmClienteAtividades.clinicaId, clinicaId), eq(crmClienteAtividades.tipo, "tarefa"), isNull(crmClienteAtividades.feitaEm)))
    .orderBy(sql`${crmClienteAtividades.venceEm} asc nulls last`, asc(crmClienteAtividades.criadoEm))
    .limit(200);
}

/**
 * Avanço automático (a IA combinou um horário, começou a conversa…): só anda para a FRENTE e só entre
 * etapas abertas que a clínica ainda tem. Nunca mexe em quem já foi decidido pela empresa.
 */
export async function avancarSozinho(db: Db, clinicaId: string, contatoId: string, destino: "conversando" | "agendado") {
  const etapas = await etapasDoCliente(db, clinicaId);
  const alvo = etapas.findIndex((e) => e.chave === destino && e.tipo === "aberta");
  if (alvo < 0) return false;
  const [l] = await db.select({ etapa: crmCliente.etapa }).from(crmCliente).where(and(eq(crmCliente.contatoId, contatoId), eq(crmCliente.clinicaId, clinicaId)));
  const atual = Math.max(0, etapas.findIndex((e) => e.chave === (l?.etapa ?? etapas[0].chave)));
  if (etapas[atual].tipo !== "aberta" || atual >= alvo) return false;
  await gravar(db, clinicaId, contatoId, { etapa: destino }, "IA");
  return true;
}

/** Planilha (CSV com ; e acento certo no Excel). Célula que parece fórmula é neutralizada. */
export async function planilhaCrm(db: Db, clinicaId: string, filtro: FiltroCrm = {}) {
  const f = await funilCliente(db, clinicaId, filtro);
  const nome = new Map(f.etapas.map((e) => [e.chave, e.nome]));
  const cel = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const linhas = f.cartoes.map((x) =>
    [x.nome ?? "", x.telefone, x.email, nome.get(x.etapa) ?? x.etapa, (x.valorCentavos / 100).toFixed(2).replace(".", ","), x.interesse, x.origem, x.responsavel, x.etiquetas.join(", "), x.proxima ?? "", x.motivoPerda, x.notas]
      .map(cel)
      .join(";"),
  );
  return `﻿${["Nome", "Telefone", "E-mail", "Etapa", "Valor (R$)", "Interesse", "Origem", "Responsável", "Etiquetas", "Próximo passo", "Motivo da perda", "Anotações"].map(cel).join(";")}\r\n${linhas.join("\r\n")}`;
}
