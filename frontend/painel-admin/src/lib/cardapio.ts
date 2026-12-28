import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { baseArquivos, baseConhecimento, clinicas, preferencias } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import type { Quem } from "./catalogos";
import { hojeDoCliente } from "./datas-especiais";
import { temExclusiva } from "./exclusivos";
import { acharArquivoPeloNome, BASE_MAX_CARACTERES, itensComArquivo, listarBase, receberArquivoDaBase, TIPOS_ARQUIVO_ENVIAVEL } from "./ia-contexto";
import { ARQUIVO_MAX_BYTES, transcreverAnexo } from "./transcrever";

/**
 * CARDÁPIO (28/12/2026, pedido do Matheus para a Rock's). O próprio cliente manda o PDF ou a foto do
 * cardápio no painel dele. A IA lê tudo, passa a responder por ele e a mandar esse arquivo. É o item
 * "Cardápio" da base de dados do cliente, o mesmo que a SYN vê no admin (Base de dados).
 *
 * Diferente dos Catálogos (catalogos.ts): aqui a IA LÊ o arquivo, e só existe um.
 */
export const NOME_CARDAPIO = "Cardápio";
/** Cada envio é uma leitura paga pela SYN. */
export const MAX_ENVIOS_POR_DIA = 10;
type Marca = { em: string; quem: string; dia: string; envios: number; adotado?: boolean };
export type Cardapio = { id: string; texto: string; tipo: "pdf" | "imagem" | null; versao: number; em: string | null; quem: string | null; ilegiveis: number };

const chave = (clinicaId: string) => `cardapio:${clinicaId}`;
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

async function lerMarca(db: Db, clinicaId: string): Promise<Marca | null> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  return (p?.v as Marca | undefined) ?? null;
}
async function gravarMarca(db: Db, clinicaId: string, valor: Marca) {
  await db.insert(preferencias).values({ chave: chave(clinicaId), valor }).onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date() } });
}

async function itemDoCardapio(db: Db, clinicaId: string) {
  return acharArquivoPeloNome((await listarBase(db, clinicaId)).filter((i) => i.origem === "arquivo"), NOME_CARDAPIO);
}

/** O cardápio que está valendo (null = ainda não tem). */
export async function lerCardapio(db: Db, clinicaId: string): Promise<Cardapio | null> {
  const item = await itemDoCardapio(db, clinicaId);
  if (!item?.ativo) return null;
  const arquivo = (await itensComArquivo(db, clinicaId)).get(item.id);
  const marca = await lerMarca(db, clinicaId);
  return {
    id: item.id,
    texto: item.texto,
    tipo: !arquivo ? null : arquivo.tipo === "application/pdf" ? "pdf" : "imagem",
    versao: arquivo?.em.getTime() ?? 0,
    em: marca?.em ?? null,
    quem: marca?.quem ?? null,
    ilegiveis: item.texto.match(/\[ileg[ií]vel\]/gi)?.length ?? 0,
  };
}

/** Chegou um cardápio novo: a IA lê e ele entra no lugar do que valia. Se a leitura falhar, nada muda. */
export async function enviarCardapio(
  db: Db,
  quem: Quem,
  clinicaId: string,
  arquivo: { nome: string; tipo: string; dados: Buffer },
  ler: typeof transcreverAnexo = transcreverAnexo,
  agora = new Date(),
): Promise<void> {
  if (!TIPOS_ARQUIVO_ENVIAVEL.includes(arquivo.tipo)) throw new Error("Mande o cardápio em PDF ou em foto (JPG, PNG ou WEBP).");
  if (arquivo.dados.length > ARQUIVO_MAX_BYTES) throw new Error("O arquivo passa de 8 MB. Diminua o PDF e tente de novo.");
  if (arquivo.tipo === "application/pdf" && arquivo.dados.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("Esse arquivo não é um PDF de verdade. Salve de novo como PDF e tente outra vez.");
  const antes = await lerMarca(db, clinicaId);
  const dia = await hojeDoCliente(db, clinicaId, agora);
  const envios = antes?.dia === dia ? antes.envios : 0;
  if (envios >= MAX_ENVIOS_POR_DIA) throw new Error(`O limite é de ${MAX_ENVIOS_POR_DIA} envios por dia. Tente amanhã ou fale com a SYN.`);

  const texto = await ler(db, arquivo);
  const atual = await itemDoCardapio(db, clinicaId);
  await receberArquivoDaBase(db, quem.adminId, clinicaId, { nome: NOME_CARDAPIO, texto, arquivo, trocarId: atual?.id, iaEnvia: true });
  if (!antes) {
    // primeira vez: os cardápios que a SYN tinha posto à mão param de valer (desligados, não apagados)
    const outros = (await listarBase(db, clinicaId)).filter((i) => i.ativo && semAcento(i.nome) !== semAcento(NOME_CARDAPIO) && /^cardapio\b/.test(semAcento(i.nome))).map((i) => i.id);
    if (outros.length) await db.update(baseConhecimento).set({ ativo: false, atualizadoEm: agora }).where(and(eq(baseConhecimento.clinicaId, clinicaId), inArray(baseConhecimento.id, outros)));
  }
  await gravarMarca(db, clinicaId, { em: agora.toISOString(), quem: quem.nome, dia, envios: envios + 1 });
  await registrarAuditoria(db, { adminId: quem.adminId, acao: "ia.cardapio.trocar", alvo: clinicaId, depois: { quem: quem.nome, lado: quem.lado, arquivo: arquivo.nome }, sucesso: true });
  avisarTelaMudou();
}

/** Texto menor que isto é só um recado ("PDF com 8 páginas"), não o cardápio lido. */
const TEXTO_MINIMO = 500;

/**
 * O cardápio que a IA JÁ mandava antes desta tela existir (28/12/2026): vira o "Cardápio" das duas telas,
 * com o PDF anexado e o texto já lido. Roda quando o painel sobe; quem já tem não muda. Nada é apagado:
 * os outros itens de cardápio só ficam desligados.
 */
export async function adotarCardapios(db: Db): Promise<number> {
  let feitos = 0;
  for (const c of await db.select({ id: clinicas.id, nome: clinicas.nome }).from(clinicas)) {
    if (!temExclusiva(c.nome, "cardapio") || (await lerMarca(db, c.id))) continue;
    const itens = (await listarBase(db, c.id)).filter((i) => i.origem === "arquivo" && i.ativo && /^cardapio\b/.test(semAcento(i.nome)));
    const arquivos = await itensComArquivo(db, c.id);
    const principal = acharArquivoPeloNome(itens, NOME_CARDAPIO);
    const comPdf = [principal, ...itens.filter((i) => i.iaEnvia)].find((i) => i && arquivos.get(i.id)?.tipo === "application/pdf");
    const lido = [principal, comPdf].find((i) => i && i.texto.trim().length >= TEXTO_MINIMO);
    if (!comPdf || !lido) continue;
    const alvo = principal ?? comPdf;
    const [arquivo] = await db.select().from(baseArquivos).where(and(eq(baseArquivos.baseId, comPdf.id), eq(baseArquivos.clinicaId, c.id)));
    if (!arquivo) continue;
    await db.transaction(async (tx) => {
      if (alvo.id !== comPdf.id) await tx.insert(baseArquivos).values({ ...arquivo, baseId: alvo.id }).onConflictDoNothing();
      await tx
        .update(baseConhecimento)
        .set({ nome: NOME_CARDAPIO, texto: lido.texto, iaEnvia: true, arquivoTipo: comPdf.arquivoTipo, arquivoBytes: comPdf.arquivoBytes, atualizadoEm: new Date() })
        .where(and(eq(baseConhecimento.id, alvo.id), eq(baseConhecimento.clinicaId, c.id)));
      const outros = itens.filter((i) => i.id !== alvo.id).map((i) => i.id);
      if (outros.length) await tx.update(baseConhecimento).set({ ativo: false, atualizadoEm: new Date() }).where(and(eq(baseConhecimento.clinicaId, c.id), inArray(baseConhecimento.id, outros)));
      await gravarMarca(tx as unknown as Db, c.id, { em: arquivo.criadoEm.toISOString(), quem: "SYN", dia: "", envios: 0, adotado: true });
    });
    await registrarAuditoria(db, { adminId: null, acao: "ia.cardapio.trocar", alvo: c.id, depois: { quem: "SYN", adotado: comPdf.nome }, sucesso: true });
    feitos++;
  }
  if (feitos) avisarTelaMudou();
  return feitos;
}

/** Corrige o que a IA leu (ex.: um preço que ela não enxergou direito na foto). */
export async function corrigirCardapio(db: Db, quem: Quem, clinicaId: string, texto: string) {
  const t = texto.trim();
  if (!t) throw new Error("O texto está vazio.");
  if (t.length > BASE_MAX_CARACTERES) throw new Error("O texto está grande demais (máx. 80 mil letras).");
  const item = await itemDoCardapio(db, clinicaId);
  if (!item) throw new Error("Mande o cardápio primeiro.");
  await db.update(baseConhecimento).set({ texto: t, atualizadoEm: new Date() }).where(and(eq(baseConhecimento.id, item.id), eq(baseConhecimento.clinicaId, clinicaId)));
  await registrarAuditoria(db, { adminId: quem.adminId, acao: "ia.cardapio.corrigir", alvo: clinicaId, depois: { quem: quem.nome, lado: quem.lado }, sucesso: true });
  avisarTelaMudou();
}

/**
 * Vai para a IA DEPOIS do prompt: com cardápio mandado por esta tela, é ele que vale. Assim um preço
 * antigo que tenha ficado escrito no prompt não ganha do cardápio novo.
 */
export async function blocoCardapioVale(db: Db, clinicaId: string): Promise<string> {
  const marca = await lerMarca(db, clinicaId);
  // o que já estava no ar (adotado) foi conferido junto com o prompt: os dois continuam valendo juntos
  if (!marca || marca.adotado || !(await lerCardapio(db, clinicaId))) return "";
  return [
    `CARDÁPIO QUE VALE: o item "### ${NOME_CARDAPIO}" da base de dados é o cardápio atual da empresa.`,
    "- Produtos, sabores, ingredientes, tamanhos e preços: use sempre os dele. Se as instruções da empresa trouxerem outro preço ou outro item, ignore o delas e use o do cardápio. Item que está nas instruções e não está no cardápio saiu: não ofereça.",
    "- Continuam valendo as instruções da empresa sobre rodízio, promoções, happy hour, aniversário, taxa de entrega, horários e sobre quando falar ou não falar de preço.",
    `- Onde estiver [ilegível], não adivinhe: diga que a equipe confirma.`,
    `- Pediram o cardápio: mande o arquivo "${NOME_CARDAPIO}".`,
  ].join("\n");
}
