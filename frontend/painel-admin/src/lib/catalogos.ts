import { and, asc, eq, isNotNull, lte } from "drizzle-orm";
import type { Db } from "@/db";
import { baseArquivos, baseConhecimento, preferencias, clinicas } from "@/db/schema";
import { soCardapio } from "./exclusivos";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { hojeDoCliente } from "./datas-especiais";
import { acharArquivoPeloNome, guardarArquivoDaBase } from "./ia-contexto";
import { ARQUIVO_MAX_BYTES } from "./transcrever";

/**
 * CATÁLOGOS (28/12/2026, pedido do Breno para o Rafael Modenuti). O próprio cliente cuida dos catálogos
 * que a IA manda: vários, cada um em PDF ou em link, com data de vencimento. Cada catálogo é um item da
 * base de dados (`base_conhecimento.catalogo`): o envio pelo WhatsApp é o mesmo de qualquer arquivo.
 *
 * Venceu (no dia seguinte a `vale_ate`, no fuso do cliente): a IA para de mandar na hora (o filtro está em
 * ia-contexto.ts) e, em até 10 minutos, `apagarVencidos` apaga o PDF ou o link. O nome e o resumo ficam na
 * lista como "vencido", para a pessoa só colocar o novo no lugar.
 *
 * O PDF não é lido pela IA: quem escreve o que tem nele é a pessoa (o resumo). Catálogo grande gastaria
 * muito a cada resposta.
 */
export const MAX_CATALOGOS = 20;
export const RESUMO_MAX = 3_000;
const LINK_MAX = 500;
const UUID = /^[0-9a-f-]{36}$/i;

export type Quem = { adminId: string | null; nome: string; lado: "cliente" | "admin" };
export type Catalogo = {
  id: string;
  nome: string;
  resumo: string;
  tipo: "pdf" | "link" | null;
  link: string | null;
  bytes: number | null;
  valeAte: string | null;
  situacao: "no ar" | "pausado" | "vencido";
  mudadoEm: string;
};

const chave = (clinicaId: string) => `catalogos:${clinicaId}`;

/** A tela Catálogos aparece no painel do cliente? (a SYN liga por cliente, na Base de dados do admin) */
export async function catalogosLigados(db: Db, clinicaId: string): Promise<boolean> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  if ((p?.v as { ligado?: boolean } | undefined)?.ligado !== true) return false;
  // quem tem a tela Cardápio (Rock's) usa só ela
  const [c] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, clinicaId));
  return !!c && !soCardapio(c.nome);
}

export async function ligarCatalogos(db: Db, adminId: string, clinicaId: string, ligado: boolean) {
  const valor = { ligado };
  await db
    .insert(preferencias)
    .values({ chave: chave(clinicaId), valor, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date(), atualizadoPor: adminId } });
  await registrarAuditoria(db, { adminId, acao: "ia.catalogos.ligar", alvo: clinicaId, depois: valor, sucesso: true });
  avisarTelaMudou();
}

const doCliente = (clinicaId: string, id: string) => and(eq(baseConhecimento.id, id), eq(baseConhecimento.clinicaId, clinicaId), eq(baseConhecimento.catalogo, true));

export async function listarCatalogos(db: Db, clinicaId: string, agora = new Date()): Promise<Catalogo[]> {
  const hoje = await hojeDoCliente(db, clinicaId, agora);
  const itens = await db
    .select({ i: baseConhecimento, arquivo: baseArquivos.baseId })
    .from(baseConhecimento)
    .leftJoin(baseArquivos, eq(baseArquivos.baseId, baseConhecimento.id))
    .where(and(eq(baseConhecimento.clinicaId, clinicaId), eq(baseConhecimento.catalogo, true)))
    .orderBy(asc(baseConhecimento.criadoEm));
  return itens.map(({ i, arquivo }) => ({
    id: i.id,
    nome: i.nome,
    resumo: i.texto,
    tipo: i.link ? "link" : arquivo ? "pdf" : null,
    link: i.link,
    bytes: i.arquivoBytes,
    valeAte: i.valeAte,
    situacao: i.valeAte && i.valeAte < hoje ? "vencido" : i.ativo ? "no ar" : "pausado",
    mudadoEm: i.atualizadoEm.toISOString(),
  }));
}

/** Confere o link. Só o Google Drive é aberto daqui (o servidor não visita endereços livres). */
export async function conferirLink(bruto: string, buscar: typeof fetch = fetch): Promise<string> {
  const link = bruto.trim();
  let u: URL;
  try {
    u = new URL(link);
  } catch {
    throw new Error("Esse link não parece certo. Copie de novo, começando com https://");
  }
  if (u.protocol !== "https:" || u.username || /\s/.test(link)) throw new Error("O link precisa começar com https://");
  if (link.length > LINK_MAX) throw new Error("Esse link é comprido demais.");
  if (u.hostname !== "drive.google.com" && u.hostname !== "docs.google.com") return link;
  let status: number;
  let destino: string;
  try {
    const r = await buscar(link, { redirect: "manual", signal: AbortSignal.timeout(8_000) });
    status = r.status;
    destino = r.headers.get("location") ?? "";
  } catch {
    return link; // o Google não respondeu agora: não impede de salvar
  }
  if (status === 404 || status === 410) throw new Error("O Google Drive não achou esse arquivo. Confira se ele não foi apagado e copie o link de novo.");
  if (status === 401 || status === 403 || destino.startsWith("https://accounts.google.com/"))
    throw new Error("Esse arquivo do Drive está fechado. No Drive, clique em Compartilhar e escolha “Qualquer pessoa com o link”. Depois, salve de novo.");
  return link;
}

export type DadosCatalogo = { id?: string; nome: string; resumo: string; valeAte?: string | null; link?: string; arquivo?: { nome: string; dados: Buffer } };

/**
 * Adiciona ou muda um catálogo. Mandou PDF ou link novo: entra no lugar do que estava. Não mandou: fica
 * o que já tinha (só não vale para catálogo vencido, que precisa de um novo).
 */
export async function salvarCatalogo(db: Db, quem: Quem, clinicaId: string, d: DadosCatalogo, agora = new Date(), buscar: typeof fetch = fetch): Promise<{ nome: string; trocou: boolean }> {
  const nome = d.nome.replace(/[\s|[\]]+/g, " ").trim().slice(0, 80);
  const resumo = d.resumo.trim();
  const valeAte = d.valeAte?.trim() || null;
  if (!nome) throw new Error("Dê um nome ao catálogo (ex.: Catálogo geral).");
  if (!resumo) throw new Error("Escreva o que tem no catálogo. É por esse texto que a IA sabe qual mandar.");
  if (resumo.length > RESUMO_MAX) throw new Error(`O texto está grande demais (máx. ${RESUMO_MAX.toLocaleString("pt-BR")} letras).`);
  const hoje = await hojeDoCliente(db, clinicaId, agora);
  if (valeAte && (!/^\d{4}-\d{2}-\d{2}$/.test(valeAte) || Number.isNaN(Date.parse(valeAte)))) throw new Error("A data de vencimento não está certa.");
  if (valeAte && valeAte < hoje) throw new Error("A data de vencimento já passou. Escolha hoje ou um dia mais para a frente.");
  if (d.arquivo && d.link?.trim()) throw new Error("Escolha um só: o PDF ou o link.");
  if (d.arquivo) {
    if (d.arquivo.dados.length > ARQUIVO_MAX_BYTES) throw new Error("O PDF passa de 8 MB. Coloque no Google Drive e use a opção Link.");
    if (d.arquivo.dados.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("Esse arquivo não é um PDF.");
  }
  const link = d.link?.trim() ? await conferirLink(d.link, buscar) : null;

  const base = await db.select({ id: baseConhecimento.id, nome: baseConhecimento.nome, catalogo: baseConhecimento.catalogo }).from(baseConhecimento).where(eq(baseConhecimento.clinicaId, clinicaId));
  // a IA escolhe pelo nome: dois iguais fariam sair o errado
  if (acharArquivoPeloNome(base.filter((b) => b.id !== d.id), nome)) throw new Error(`Já existe um item chamado “${nome}”. Use outro nome ou mude o que já existe.`);

  if (!d.id) {
    if (!d.arquivo && !link) throw new Error("Escolha o PDF ou cole o link do catálogo.");
    if (base.filter((b) => b.catalogo).length >= MAX_CATALOGOS) throw new Error(`O limite é de ${MAX_CATALOGOS} catálogos. Remova um que não usa mais.`);
  } else {
    const atual = (await listarCatalogos(db, clinicaId, agora)).find((c) => c.id === d.id);
    if (!atual) throw new Error("Esse catálogo não existe mais. Atualize a página.");
    if (!d.arquivo && !link && (atual.situacao === "vencido" || !atual.tipo)) throw new Error("Esse catálogo venceu. Coloque o PDF ou o link novo.");
  }

  const novo = !!(d.arquivo || link);
  await db.transaction(async (tx) => {
    const campos = {
      nome,
      texto: resumo,
      valeAte,
      atualizadoEm: agora,
      ...(novo
        ? { link, ativo: true, iaEnvia: !!d.arquivo, origem: d.arquivo ? ("arquivo" as const) : ("texto" as const), arquivoTipo: d.arquivo ? "application/pdf" : null, arquivoBytes: d.arquivo?.dados.length ?? null }
        : {}),
    };
    let id = d.id;
    if (id) await tx.update(baseConhecimento).set(campos).where(doCliente(clinicaId, id));
    else [{ id }] = await tx.insert(baseConhecimento).values({ ...campos, origem: d.arquivo ? "arquivo" : "texto", clinicaId, catalogo: true, criadoPor: quem.adminId }).returning({ id: baseConhecimento.id });
    if (novo) await tx.delete(baseArquivos).where(and(eq(baseArquivos.baseId, id), eq(baseArquivos.clinicaId, clinicaId)));
    if (d.arquivo) await guardarArquivoDaBase(tx as unknown as Db, clinicaId, id, { nome: d.arquivo.nome, tipo: "application/pdf", dados: d.arquivo.dados });
  });
  await registrarAuditoria(db, { adminId: quem.adminId, acao: d.id ? "ia.catalogo.trocar" : "ia.catalogo.adicionar", alvo: clinicaId, depois: { quem: quem.nome, lado: quem.lado, nome, valeAte, novo: d.arquivo ? "pdf" : link ? "link" : null }, sucesso: true });
  avisarTelaMudou();
  return { nome, trocou: !!d.id };
}

export async function pausarCatalogo(db: Db, quem: Quem, clinicaId: string, id: string, pausar: boolean) {
  if (!UUID.test(id)) throw new Error("Catálogo não encontrado.");
  const [r] = await db.update(baseConhecimento).set({ ativo: !pausar, atualizadoEm: new Date() }).where(doCliente(clinicaId, id)).returning({ nome: baseConhecimento.nome });
  if (!r) throw new Error("Esse catálogo não existe mais. Atualize a página.");
  await registrarAuditoria(db, { adminId: quem.adminId, acao: "ia.catalogo.trocar", alvo: clinicaId, depois: { quem: quem.nome, lado: quem.lado, nome: r.nome, pausado: pausar }, sucesso: true });
  avisarTelaMudou();
  return r.nome;
}

export async function removerCatalogo(db: Db, quem: Quem, clinicaId: string, id: string) {
  if (!UUID.test(id)) throw new Error("Catálogo não encontrado.");
  const [r] = await db.delete(baseConhecimento).where(doCliente(clinicaId, id)).returning({ nome: baseConhecimento.nome });
  if (!r) throw new Error("Esse catálogo não existe mais. Atualize a página.");
  await registrarAuditoria(db, { adminId: quem.adminId, acao: "ia.catalogo.remover", alvo: clinicaId, depois: { quem: quem.nome, lado: quem.lado, nome: r.nome }, sucesso: true });
  avisarTelaMudou();
  return r.nome;
}

/** Apaga o PDF ou o link dos catálogos vencidos. O nome, o resumo e a data ficam, como "vencido". */
export async function apagarVencidos(db: Db, agora = new Date()): Promise<number> {
  // corte largo (o fuso mais adiantado); o certo, no fuso de cada cliente, é conferido abaixo
  const corte = new Date(agora.getTime() + 14 * 3_600_000).toISOString().slice(0, 10);
  const candidatos = await db
    .select({ id: baseConhecimento.id, clinicaId: baseConhecimento.clinicaId, nome: baseConhecimento.nome, valeAte: baseConhecimento.valeAte, link: baseConhecimento.link, arquivo: baseArquivos.baseId })
    .from(baseConhecimento)
    .leftJoin(baseArquivos, eq(baseArquivos.baseId, baseConhecimento.id))
    .where(and(eq(baseConhecimento.catalogo, true), isNotNull(baseConhecimento.valeAte), lte(baseConhecimento.valeAte, corte)));
  let apagados = 0;
  for (const c of candidatos) {
    if (!c.link && !c.arquivo) continue;
    if (c.valeAte! >= (await hojeDoCliente(db, c.clinicaId, agora))) continue;
    const feito = await db.transaction(async (tx) => {
      // a mesma data de antes: se alguém renovou neste instante, não apaga o novo
      const [r] = await tx
        .update(baseConhecimento)
        .set({ link: null, arquivoBytes: null, iaEnvia: false })
        .where(and(doCliente(c.clinicaId, c.id), eq(baseConhecimento.valeAte, c.valeAte!)))
        .returning({ id: baseConhecimento.id });
      if (r) await tx.delete(baseArquivos).where(eq(baseArquivos.baseId, c.id));
      return !!r;
    });
    if (!feito) continue;
    apagados++;
    await registrarAuditoria(db, { adminId: null, acao: "ia.catalogo.vencer", alvo: c.clinicaId, depois: { nome: c.nome, valeAte: c.valeAte }, sucesso: true });
  }
  if (apagados) avisarTelaMudou();
  return apagados;
}

/** Uma porta só para as duas telas (cliente e admin): lê o formulário e devolve a frase para mostrar. */
export async function receberFormCatalogo(db: Db, quem: Quem, clinicaId: string, form: FormData): Promise<string> {
  const campo = (n: string) => String(form.get(n) ?? "");
  const acao = campo("acao");
  const id = campo("id");
  if (id && !UUID.test(id)) throw new Error("Catálogo não encontrado.");
  if (acao === "remover") return `“${await removerCatalogo(db, quem, clinicaId, id)}” foi removido. A IA não manda mais.`;
  if (acao === "pausar") return `“${await pausarCatalogo(db, quem, clinicaId, id, true)}” está pausado. A IA não manda até você voltar.`;
  if (acao === "voltar") return `“${await pausarCatalogo(db, quem, clinicaId, id, false)}” voltou. A IA já pode mandar.`;
  const tipo = campo("tipo");
  const a = form.get("arquivo");
  const arquivo = tipo === "pdf" && a instanceof File && a.size ? a : null;
  if (arquivo && arquivo.size > ARQUIVO_MAX_BYTES) throw new Error("O PDF passa de 8 MB. Coloque no Google Drive e use a opção Link.");
  const r = await salvarCatalogo(db, quem, clinicaId, {
    id: id || undefined,
    nome: campo("nome"),
    resumo: campo("resumo"),
    valeAte: campo("valeAte"),
    link: tipo === "link" ? campo("link") : undefined,
    arquivo: arquivo ? { nome: arquivo.name, dados: Buffer.from(await arquivo.arrayBuffer()) } : undefined,
  });
  return `“${r.nome}” ${r.trocou ? "foi atualizado" : "está no ar"}. A IA já usa na próxima resposta.`;
}
