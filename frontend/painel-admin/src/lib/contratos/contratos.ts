import { and, asc, desc, eq, isNull, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, clinicas, clinicaWhatsapp, contratoArquivos, contratoModelos, contratos, preferencias, recursosControle, STATUS_CONTRATO } from "@/db/schema";
import { avisarTelaMudou } from "../ao-vivo";
import { registrarAuditoria } from "../auditoria";
import { cifrar, decifrar } from "../seguranca/cripto";
import { MODELO_CONTRATO_V1 } from "./modelo-v1";
import { MODELO_CONTRATO_V2 } from "./modelo-v2";

/**
 * CONTRATOS (03/12/2026). O texto do modelo, os campos e os arquivos ficam CIFRADOS no banco
 * (AES-256-GCM com a APP_SECRET_KEY): quem copiar o banco não lê nada. Caminho de cada contrato:
 *   rascunho (a SYN preenche os campos dela) → aguardando_cliente (aparece no painel do cliente)
 *   → preenchido (o cliente pôs os dados e enviou; o texto final é congelado) → assinado (o PDF
 *   assinado no gov.br foi enviado). Dá para cancelar antes de assinado.
 * Quem acessa no admin: o dono e quem ele liberar (admins.contratos_liberado); "só leitura" nunca.
 */
export type StatusContrato = (typeof STATUS_CONTRATO)[number];
export const NOMES_STATUS: Record<StatusContrato, string> = {
  rascunho: "Rascunho (SYN preenchendo)",
  aguardando_cliente: "Esperando o cliente preencher",
  preenchido: "Preenchido: falta assinar",
  assinado: "Assinado",
  cancelado: "Cancelado",
};

/** Campos que o CLIENTE preenche no painel dele (nome do campo no contrato → rótulo e ajuda). */
export const CAMPOS_CLIENTE: [string, string, string][] = [
  ["RAZÃO SOCIAL OU NOME DO CLIENTE", "Razão social (ou seu nome completo, se for pessoa física)", "Como está no CNPJ ou no documento"],
  ["NOME FANTASIA", "Nome fantasia", "O nome que os seus clientes conhecem"],
  ["CNPJ OU CPF DO CLIENTE", "CNPJ (ou CPF)", "Só números"],
  ["ENDEREÇO COMPLETO DO CLIENTE", "Endereço completo", "Rua, número, bairro, cidade, estado e CEP"],
  ["E-MAIL DO CLIENTE", "E-mail", "Para receber avisos do contrato"],
  ["WHATSAPP DO CLIENTE", "WhatsApp para contato", "Com DDD"],
  ["NOME DO REPRESENTANTE DO CLIENTE", "Nome de quem assina", "Sócio ou responsável legal"],
  ["CPF DO REPRESENTANTE DO CLIENTE", "CPF de quem assina", "Só números"],
];
/** Dados fixos da SYN (Configurações dos contratos), iguais em todo contrato. */
export const CAMPOS_SYN_FIXOS: [string, string][] = [
  ["NOME EMPRESARIAL DO MEI", "Nome empresarial (MEI)"],
  ["CNPJ DO MEI", "CNPJ da SYN"],
  ["ENDEREÇO COMPLETO DA SEDE", "Endereço da sede"],
  ["NOME COMPLETO DO TITULAR", "Nome completo do titular"],
  ["CPF DO TITULAR", "CPF do titular"],
];
const CHAVE_DADOS_SYN = "contratos.dados_syn";
const CHAVE_MODELO_V2 = "contratos.modelo_v2";
const NOME_V1_ANTIGO = "Prestação de serviços (v1)";
const NOME_V1 = "Versão 1: com a API oficial da Meta";
const NOME_V2 = "Versão 2: sem a API oficial da Meta (padrão)";
const LIMITE_ARQUIVO = 10 * 1024 * 1024;

/** Todos os campos [ASSIM] do texto, na ordem em que aparecem. */
export function camposDoTexto(texto: string): string[] {
  return [...new Set([...texto.matchAll(/\[([A-ZÀ-Ú0-9][A-ZÀ-Ú0-9 /\-–ºª.,()]{1,60})\]/g)].map((m) => m[1].trim()))];
}
const clientes = new Set(CAMPOS_CLIENTE.map(([c]) => c));
const fixos = new Set(CAMPOS_SYN_FIXOS.map(([c]) => c));
/** Campos que a SYN preenche em cada contrato (tudo que não é do cliente nem dado fixo da SYN). */
export const camposDaSyn = (texto: string) => camposDoTexto(texto).filter((c) => !clientes.has(c) && !fixos.has(c));

/** Troca os campos pelo que foi preenchido; o que faltar fica marcado ⟦CAMPO⟧ (a tela destaca). */
export function preencher(texto: string, valores: Record<string, string>): string {
  return texto.replace(/\[([A-ZÀ-Ú0-9][A-ZÀ-Ú0-9 /\-–ºª.,()]{1,60})\]/g, (todo, nome: string) => {
    const v = valores[nome.trim()]?.trim();
    return v ? v : `⟦${nome.trim()}⟧`;
  });
}

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Markdown simples do contrato → HTML seguro (títulos, negrito, parágrafos, campos faltando em destaque). */
export function contratoEmHtml(texto: string): string {
  const linha = (t: string) =>
    escapar(t)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/⟦([^⟧]+)⟧/g, '<mark class="campo-faltando">[$1]</mark>');
  return texto
    .split(/\n{2,}/)
    .map((bloco) => {
      const b = bloco.trim();
      if (!b) return "";
      if (/^---+$/.test(b)) return "<hr />";
      if (b.startsWith("## ")) return `<h2>${linha(b.slice(3))}</h2>`;
      if (b.startsWith("# ")) return `<h1>${linha(b.slice(2))}</h1>`;
      return `<p>${b.split("\n").map(linha).join("<br />")}</p>`;
    })
    .join("\n");
}

// ── cifra de objetos ──
const cifrarObj = (o: unknown) => cifrar(JSON.stringify(o));
const decifrarObj = <T>(c: string | null | undefined, padrao: T): T => {
  if (!c) return padrao;
  try {
    return JSON.parse(decifrar(c)) as T;
  } catch {
    return padrao;
  }
};

// ── quem pode ──
export async function podeContratos(db: Db, adminId: string): Promise<boolean> {
  const [a] = await db.select({ email: admins.email, papel: admins.papel, liberado: admins.contratosLiberado }).from(admins).where(eq(admins.id, adminId));
  if (!a || a.papel === "leitura") return false;
  const { ehDono } = await import("../auth/acessos");
  return ehDono(a.email) || a.liberado;
}

export async function exigirPodeContratos(db: Db, adminId: string) {
  if (!(await podeContratos(db, adminId))) throw new Error("Você não tem acesso aos contratos. Peça ao dono para liberar em Configurações → Acessos.");
}

/** O dono libera ou tira o acesso de alguém aos contratos. */
export async function liberarContratos(db: Db, porId: string, alvoId: string, liberar: boolean) {
  const [por] = await db.select({ email: admins.email }).from(admins).where(eq(admins.id, porId));
  const { ehDono } = await import("../auth/acessos");
  if (!por || !ehDono(por.email)) throw new Error("Só o dono libera o acesso aos contratos.");
  const [alvo] = await db.update(admins).set({ contratosLiberado: liberar }).where(eq(admins.id, alvoId)).returning({ email: admins.email });
  if (!alvo) throw new Error("Acesso não encontrado.");
  await registrarAuditoria(db, { adminId: porId, acao: "contrato.acesso", alvo: alvo.email, depois: { liberado: liberar }, sucesso: true });
  avisarTelaMudou();
}

// ── dados fixos da SYN ──
export async function lerDadosSyn(db: Db): Promise<Record<string, string>> {
  const [p] = await db.select().from(preferencias).where(eq(preferencias.chave, CHAVE_DADOS_SYN));
  return decifrarObj<Record<string, string>>(typeof p?.valor === "string" ? p.valor : null, {});
}
export async function salvarDadosSyn(db: Db, adminId: string, dados: Record<string, string>) {
  await exigirPodeContratos(db, adminId);
  const limpo = Object.fromEntries(CAMPOS_SYN_FIXOS.map(([c]) => [c, (dados[c] ?? "").trim().slice(0, 300)]));
  const valor = cifrarObj(limpo);
  await db
    .insert(preferencias)
    .values({ chave: CHAVE_DADOS_SYN, valor, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoPor: adminId, atualizadoEm: new Date() } });
  await registrarAuditoria(db, { adminId, acao: "contrato.dados_syn", sucesso: true });
  avisarTelaMudou();
}

// ── modelos ──
/** Cria o modelo inicial (o contrato do Breno) na primeira vez. */
export async function garantirModeloInicial(db: Db) {
  const [algum] = await db.select({ id: contratoModelos.id }).from(contratoModelos).limit(1);
  if (algum) return;
  await db.insert(contratoModelos).values({ nome: NOME_V1, conteudoCifrado: cifrar(MODELO_CONTRATO_V1) });
}

/** Põe a versão 2 uma vez só (31/12/2026). A marca em `preferencias` evita repetir e respeita o que for mudado no modelo depois. */
async function garantirModeloV2(db: Db) {
  const [ja] = await db.select({ c: preferencias.chave }).from(preferencias).where(eq(preferencias.chave, CHAVE_MODELO_V2));
  if (ja) return;
  await db.transaction(async (tx) => {
    const [marcou] = await tx.insert(preferencias).values({ chave: CHAVE_MODELO_V2, valor: { criado: true } }).onConflictDoNothing().returning({ c: preferencias.chave });
    if (!marcou) return;
    // o nome diz qual usar; se alguém já tinha trocado o nome da versão 1, fica como está
    await tx.update(contratoModelos).set({ nome: NOME_V1 }).where(eq(contratoModelos.nome, NOME_V1_ANTIGO));
    await tx.insert(contratoModelos).values({ nome: NOME_V2, conteudoCifrado: cifrar(MODELO_CONTRATO_V2) });
  });
}

export async function listarModelos(db: Db) {
  await garantirModeloInicial(db);
  await garantirModeloV2(db);
  // o mais novo primeiro: é o que já vem escolhido ao criar um contrato
  const l = await db.select().from(contratoModelos).orderBy(desc(contratoModelos.ativo), desc(contratoModelos.criadoEm), desc(contratoModelos.nome));
  return l.map(({ conteudoCifrado, ...m }) => ({ ...m, conteudo: decifrar(conteudoCifrado) }));
}

export async function salvarModelo(db: Db, adminId: string, d: { id?: string; nome: string; plano: string; conteudo: string; ativo: boolean }) {
  await exigirPodeContratos(db, adminId);
  const nome = d.nome.trim().slice(0, 120);
  if (!nome) throw new Error("Dê um nome para o modelo.");
  if (d.conteudo.trim().length < 50) throw new Error("O texto do contrato está vazio ou curto demais.");
  if (d.conteudo.length > 300_000) throw new Error("Texto grande demais.");
  const valores = { nome, plano: d.plano.trim() || null, conteudoCifrado: cifrar(d.conteudo), ativo: d.ativo, atualizadoEm: new Date() };
  if (d.id) {
    const [antes] = await db.select({ versao: contratoModelos.versao }).from(contratoModelos).where(eq(contratoModelos.id, d.id));
    if (!antes) throw new Error("Modelo não encontrado.");
    await db.update(contratoModelos).set({ ...valores, versao: antes.versao + 1 }).where(eq(contratoModelos.id, d.id));
  } else {
    await db.insert(contratoModelos).values({ ...valores, criadoPor: adminId });
  }
  await registrarAuditoria(db, { adminId, acao: "contrato.modelo", alvo: nome, sucesso: true });
  avisarTelaMudou();
}

// ── contratos ──
async function proximoNumero(db: Db, agora = new Date()) {
  const ano = agora.getUTCFullYear();
  const lista = await db.select({ n: contratos.numero }).from(contratos);
  const maior = lista.map((x) => Number(x.n.match(new RegExp(`^SYN-${ano}-(\\d+)$`))?.[1] ?? 0)).reduce((a, b) => Math.max(a, b), 0);
  return `SYN-${ano}-${String(maior + 1).padStart(3, "0")}`;
}

/** Sugestões para os campos da SYN, a partir do cadastro do cliente. */
async function sugestoes(db: Db, clinicaId: string): Promise<Record<string, string>> {
  const [c] = await db
    .select({ plano: clinicas.plano, numero: clinicaWhatsapp.numero })
    .from(clinicas)
    .leftJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .where(eq(clinicas.id, clinicaId));
  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "long", year: "numeric" });
  return {
    "NOME DO PLANO": c?.plano ?? "",
    "NÚMERO ATENDIDO PELA IA": c?.numero ?? "",
    CIDADE: "Porto Feliz/SP",
    DATA: hoje,
  };
}

export async function criarContrato(db: Db, adminId: string, clinicaId: string, modeloId: string) {
  await exigirPodeContratos(db, adminId);
  const [cl] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, clinicaId));
  if (!cl) throw new Error("Cliente não encontrado.");
  const [m] = await db.select().from(contratoModelos).where(eq(contratoModelos.id, modeloId));
  if (!m) throw new Error("Escolha um modelo de contrato.");
  const numero = await proximoNumero(db);
  const campos = { ...(await sugestoes(db, clinicaId)), "NÚMERO DO CONTRATO": numero };
  const [c] = await db
    .insert(contratos)
    .values({ clinicaId, clienteNome: cl.nome, numero, modeloId, modeloCifrado: m.conteudoCifrado, camposSynCifrado: cifrarObj(campos), criadoPor: adminId })
    .returning({ id: contratos.id });
  await registrarAuditoria(db, { adminId, acao: "contrato.criar", alvo: clinicaId, depois: { numero }, sucesso: true });
  avisarTelaMudou();
  return c.id;
}

export type ContratoAberto = Awaited<ReturnType<typeof abrirContrato>>;

/** O contrato com tudo decifrado e o texto montado (final, se já preenchido). */
export async function abrirContrato(db: Db, id: string) {
  const [c] = await db.select().from(contratos).where(eq(contratos.id, id));
  if (!c) throw new Error("Contrato não encontrado.");
  const modelo = decifrar(c.modeloCifrado);
  const camposSyn = decifrarObj<Record<string, string>>(c.camposSynCifrado, {});
  const camposCliente = decifrarObj<Record<string, string>>(c.camposClienteCifrado, {});
  const dadosSyn = await lerDadosSyn(db);
  const texto = c.textoFinalCifrado ? decifrar(c.textoFinalCifrado) : preencher(modelo, { ...dadosSyn, ...camposSyn, ...camposCliente });
  const arquivos = await db
    .select({ id: contratoArquivos.id, nome: contratoArquivos.nome, tipo: contratoArquivos.tipo, bytes: contratoArquivos.bytes, papel: contratoArquivos.papel, enviadoPor: contratoArquivos.enviadoPor, criadoEm: contratoArquivos.criadoEm })
    .from(contratoArquivos)
    .where(eq(contratoArquivos.contratoId, id))
    .orderBy(asc(contratoArquivos.criadoEm));
  const { modeloCifrado: _a, camposSynCifrado: _b, camposClienteCifrado: _c, textoFinalCifrado: _d, ...resto } = c;
  return { ...resto, modelo, camposSyn, camposCliente, dadosSyn, texto, faltando: [...texto.matchAll(/⟦([^⟧]+)⟧/g)].map((x) => x[1]), arquivos };
}

export async function contratosDoCliente(db: Db, clinicaId: string) {
  return db.select({ id: contratos.id, numero: contratos.numero, status: contratos.status, criadoEm: contratos.criadoEm }).from(contratos).where(eq(contratos.clinicaId, clinicaId)).orderBy(desc(contratos.criadoEm));
}

export async function todosContratos(db: Db) {
  return db
    .select({ id: contratos.id, numero: contratos.numero, status: contratos.status, clienteNome: contratos.clienteNome, clinicaId: contratos.clinicaId, criadoEm: contratos.criadoEm, preenchidoEm: contratos.preenchidoEm, assinadoEm: contratos.assinadoEm })
    .from(contratos)
    .orderBy(desc(contratos.criadoEm));
}

async function mudarStatus(db: Db, id: string, de: StatusContrato[], para: StatusContrato, extra: Partial<typeof contratos.$inferInsert> = {}) {
  const [c] = await db.select({ status: contratos.status }).from(contratos).where(eq(contratos.id, id));
  if (!c) throw new Error("Contrato não encontrado.");
  if (!de.includes(c.status)) throw new Error(`Este contrato está "${NOMES_STATUS[c.status]}": não dá para fazer isso agora.`);
  await db.update(contratos).set({ status: para, ...extra }).where(eq(contratos.id, id));
}

export async function salvarCamposSyn(db: Db, adminId: string, id: string, campos: Record<string, string>) {
  await exigirPodeContratos(db, adminId);
  const [c] = await db.select({ status: contratos.status }).from(contratos).where(eq(contratos.id, id));
  if (!c || !["rascunho", "aguardando_cliente"].includes(c.status)) throw new Error("Só dá para mudar os campos antes de o cliente preencher.");
  const limpo = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, String(v).trim().slice(0, 2000)]));
  await db.update(contratos).set({ camposSynCifrado: cifrarObj(limpo) }).where(eq(contratos.id, id));
  await registrarAuditoria(db, { adminId, acao: "contrato.campos", alvo: id, sucesso: true });
  avisarTelaMudou();
}

export type Avisar = (clinicaId: string, texto: string) => Promise<void>;

/** Libera para o cliente ver e preencher no painel dele. */
export async function liberarParaCliente(db: Db, adminId: string, id: string, avisar?: Avisar) {
  await exigirPodeContratos(db, adminId);
  // nada da SYN pode faltar: depois que o cliente envia, o texto congela
  const [x] = await db.select().from(contratos).where(eq(contratos.id, id));
  if (x) {
    const texto = preencher(decifrar(x.modeloCifrado), { ...(await lerDadosSyn(db)), ...decifrarObj<Record<string, string>>(x.camposSynCifrado, {}) });
    const faltam = [...new Set([...texto.matchAll(/⟦([^⟧]+)⟧/g)].map((m) => m[1]))].filter((k) => !clientes.has(k));
    if (faltam.length) throw new Error(`Antes de liberar, preencha: ${faltam.join(", ")}. (Os dados fixos da SYN ficam em Contratos → Dados da SYN.)`);
  }
  await mudarStatus(db, id, ["rascunho"], "aguardando_cliente", { liberadoEm: new Date() });
  const [c] = await db.select({ numero: contratos.numero, clinicaId: contratos.clinicaId, cliente: contratos.clienteNome }).from(contratos).where(eq(contratos.id, id));
  await registrarAuditoria(db, { adminId, acao: "contrato.liberar", alvo: id, sucesso: true });
  if (avisar && c?.clinicaId) await avisar(c.clinicaId, `📄 *Contrato ${c.numero}* de ${c.cliente} liberado: o cliente já pode ler e preencher os dados em clientes.syngroup.online → Contrato.`).catch(() => undefined);
  avisarTelaMudou();
}

/** O CLIENTE envia os dados dele: o texto final é montado e congelado. */
export async function clientePreencher(db: Db, clinicaId: string, id: string, dados: Record<string, string>, avisar?: Avisar) {
  const [c] = await db.select().from(contratos).where(and(eq(contratos.id, id), eq(contratos.clinicaId, clinicaId)));
  if (!c) throw new Error("Contrato não encontrado.");
  if (c.status !== "aguardando_cliente") throw new Error("Este contrato não está esperando os seus dados.");
  const campos = Object.fromEntries(CAMPOS_CLIENTE.map(([k]) => [k, (dados[k] ?? "").trim().slice(0, 300)]));
  const faltando = CAMPOS_CLIENTE.filter(([k]) => !campos[k]).map(([, r]) => r);
  if (faltando.length) throw new Error(`Preencha: ${faltando.join(", ")}.`);
  const doc = campos["CNPJ OU CPF DO CLIENTE"].replace(/\D/g, "");
  if (doc.length !== 11 && doc.length !== 14) throw new Error("O CNPJ deve ter 14 números (ou o CPF, 11).");
  if (campos["CPF DO REPRESENTANTE DO CLIENTE"].replace(/\D/g, "").length !== 11) throw new Error("O CPF de quem assina deve ter 11 números.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(campos["E-MAIL DO CLIENTE"])) throw new Error("Confira o e-mail.");
  const texto = preencher(decifrar(c.modeloCifrado), { ...(await lerDadosSyn(db)), ...decifrarObj<Record<string, string>>(c.camposSynCifrado, {}), ...campos });
  await db
    .update(contratos)
    .set({ status: "preenchido", camposClienteCifrado: cifrarObj(campos), textoFinalCifrado: cifrar(texto), preenchidoEm: new Date() })
    .where(eq(contratos.id, id));
  await registrarAuditoria(db, { adminId: null, acao: "contrato.preenchido", alvo: id, sucesso: true });
  if (avisar) await avisar(clinicaId, `✍️ *Contrato ${c.numero}* de ${c.clienteNome}: o cliente preencheu os dados. Falta assinar no gov.br e enviar o PDF assinado.`).catch(() => undefined);
  avisarTelaMudou();
}

/** Guarda um arquivo cifrado. "assinado" marca o contrato como assinado. */
export async function guardarArquivo(
  db: Db,
  quem: { adminId: string } | { clinicaId: string },
  id: string,
  a: { nome: string; tipo: string; dados: Buffer; papel: "anexo" | "assinado" },
  avisar?: Avisar,
) {
  if ("adminId" in quem) await exigirPodeContratos(db, quem.adminId);
  const [c] = await db.select().from(contratos).where(eq(contratos.id, id));
  if (!c || ("clinicaId" in quem && c.clinicaId !== quem.clinicaId)) throw new Error("Contrato não encontrado.");
  if (c.status === "cancelado") throw new Error("Contrato cancelado.");
  if (!a.dados.length) throw new Error("Arquivo vazio.");
  if (a.dados.length > LIMITE_ARQUIVO) throw new Error("Arquivo grande demais (máx. 10 MB).");
  if (a.papel === "assinado") {
    const pdf = a.dados.subarray(0, 5).toString("latin1") === "%PDF-";
    if (!pdf) throw new Error("O contrato assinado precisa ser o PDF baixado do gov.br.");
    if (!["preenchido", "assinado"].includes(c.status)) throw new Error("Primeiro o cliente precisa preencher os dados do contrato.");
  }
  if ("clinicaId" in quem && a.papel !== "assinado") throw new Error("Pelo painel do cliente só dá para enviar o contrato assinado.");
  await db.insert(contratoArquivos).values({
    contratoId: id,
    nome: a.nome.replace(/[^\w.\- ()À-ú]/g, "_").slice(0, 120) || "arquivo",
    tipo: a.tipo || "application/octet-stream",
    bytes: a.dados.length,
    papel: a.papel,
    enviadoPor: "adminId" in quem ? "syn" : "cliente",
    dadosCifrados: cifrar(a.dados.toString("base64")),
  });
  if (a.papel === "assinado" && c.status !== "assinado") {
    await db.update(contratos).set({ status: "assinado", assinadoEm: new Date() }).where(eq(contratos.id, id));
    if (avisar && c.clinicaId) await avisar(c.clinicaId, `✅ *Contrato ${c.numero}* de ${c.clienteNome} ASSINADO. O PDF assinado está no painel (Contratos).`).catch(() => undefined);
    if (c.clinicaId) {
      // era o que faltava? então a implantação fica pronta (Em implantação → Ativa)
      const { concluirImplantacaoSePronta } = await import("../pendencias-cliente");
      await concluirImplantacaoSePronta(db, c.clinicaId).catch(() => undefined);
    }
  }
  await registrarAuditoria(db, { adminId: "adminId" in quem ? quem.adminId : null, acao: "contrato.arquivo", alvo: id, depois: { papel: a.papel, nome: a.nome }, sucesso: true });
  avisarTelaMudou();
}

/** Lê um arquivo (decifrado) conferindo de quem é. */
export async function lerArquivo(db: Db, quem: { adminId: string } | { clinicaId: string }, arquivoId: string) {
  if ("adminId" in quem) await exigirPodeContratos(db, quem.adminId);
  const [a] = await db
    .select({ arq: contratoArquivos, clinicaId: contratos.clinicaId })
    .from(contratoArquivos)
    .innerJoin(contratos, eq(contratos.id, contratoArquivos.contratoId))
    .where(eq(contratoArquivos.id, arquivoId));
  if (!a || ("clinicaId" in quem && a.clinicaId !== quem.clinicaId)) throw new Error("Arquivo não encontrado.");
  return { nome: a.arq.nome, tipo: a.arq.tipo, dados: Buffer.from(decifrar(a.arq.dadosCifrados), "base64") };
}

export async function cancelarContrato(db: Db, adminId: string, id: string) {
  await exigirPodeContratos(db, adminId);
  await mudarStatus(db, id, ["rascunho", "aguardando_cliente", "preenchido"], "cancelado", { canceladoEm: new Date() });
  await registrarAuditoria(db, { adminId, acao: "contrato.cancelar", alvo: id, sucesso: true });
  avisarTelaMudou();
}

/** Apaga de vez um RASCUNHO, com os anexos (31/12/2026). Do "liberado" em diante o cliente já viu: aí só cancelar. */
export async function excluirRascunho(db: Db, adminId: string, id: string) {
  await exigirPodeContratos(db, adminId);
  const [c] = await db
    .delete(contratos)
    .where(and(eq(contratos.id, id), eq(contratos.status, "rascunho")))
    .returning({ numero: contratos.numero, clinicaId: contratos.clinicaId, cliente: contratos.clienteNome });
  if (!c) throw new Error("Só dá para excluir rascunho. Se o contrato já foi liberado para o cliente, use Cancelar contrato.");
  await registrarAuditoria(db, { adminId, acao: "contrato.excluir", alvo: c.clinicaId ?? id, antes: { numero: c.numero, cliente: c.cliente }, sucesso: true });
  avisarTelaMudou();
}

/** O que o cliente vê no painel dele: os contratos já liberados (não rascunho nem cancelado). */
export async function contratosVisiveisAoCliente(db: Db, clinicaId: string) {
  return db
    .select({ id: contratos.id, numero: contratos.numero, status: contratos.status })
    .from(contratos)
    .where(and(eq(contratos.clinicaId, clinicaId), ne(contratos.status, "rascunho"), ne(contratos.status, "cancelado")))
    .orderBy(desc(contratos.criadoEm));
}

/** Avisa os grupos de WhatsApp ligados a este cliente (avisos e alertas). */
export function criarAvisoGrupos(db: Db, enviar: (instancia: string, para: string, texto: string) => Promise<unknown>): Avisar {
  return async (clinicaId, texto) => {
    const grupos = await db.select().from(recursosControle).where(and(eq(recursosControle.tipo, "grupo_whatsapp"), isNull(recursosControle.excluidoEm)));
    for (const g of grupos) {
      const cfg = g.config as { clinicaId?: string; instancia?: string; funcao?: string };
      if (!g.whatsappGrupoId || cfg.clinicaId !== clinicaId) continue;
      let inst = cfg.instancia ?? null;
      if (!inst && g.recursoInstanciaId) {
        const [i] = await db.select({ i: recursosControle.instancia }).from(recursosControle).where(eq(recursosControle.id, g.recursoInstanciaId));
        inst = i?.i ?? null;
      }
      if (inst) await enviar(inst, g.whatsappGrupoId, texto).catch(() => undefined);
    }
  };
}
