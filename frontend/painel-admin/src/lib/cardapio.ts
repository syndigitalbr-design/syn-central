import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { baseArquivos, baseConhecimento, clinicas, preferencias } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import type { Quem } from "./catalogos";
import { hojeDoCliente } from "./datas-especiais";
import { temExclusiva } from "./exclusivos";
import { acharArquivoPeloNome, BASE_MAX_CARACTERES, itensComArquivo, listarBase, receberArquivoDaBase, TIPOS_ARQUIVO_ENVIAVEL } from "./ia-contexto";
import { trocarPrecos, type MudancaPreco } from "./precos-texto";
import { ARQUIVO_MAX_BYTES, transcreverAnexo } from "./transcrever";

/**
 * CARDÁPIO (28/12/2026, pedido do Matheus para a Rock's). O próprio cliente manda o PDF ou a foto do
 * cardápio no painel dele. A IA lê tudo, passa a responder por ele e a mandar esse arquivo. É o item
 * "Cardápio" da base de dados do cliente, o mesmo que a SYN vê no admin (Base de dados).
 *
 * Diferente dos Catálogos (catalogos.ts): aqui a IA LÊ o arquivo. O normal é um só ("Cardápio"); se precisar,
 * dá para ter outros ("Cardápio Bebidas"), cada um com o seu arquivo e o seu texto.
 */
export const NOME_CARDAPIO = "Cardápio";
/** Cada envio é uma leitura paga pela SYN. */
export const MAX_ENVIOS_POR_DIA = 10;
export const MAX_CARDAPIOS = 5;
type Marca = { em: string; quem: string; dia: string; envios: number; adotado?: boolean; por?: Record<string, string>;
  /** Cardápios com preço mudado na tela Preços: o arquivo ainda mostra o antigo, até mandarem outro. */
  arquivoAntigo?: string[] };
export type Cardapio = { id: string; nome: string; texto: string; tipo: "pdf" | "imagem" | null; versao: number; em: string | null; quem: string | null; arquivoAntigo: boolean };

const chave = (clinicaId: string) => `cardapio:${clinicaId}`;
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

async function lerMarca(db: Db, clinicaId: string): Promise<Marca | null> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  return (p?.v as Marca | undefined) ?? null;
}
async function gravarMarca(db: Db, clinicaId: string, valor: Marca) {
  await db.insert(preferencias).values({ chave: chave(clinicaId), valor }).onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: new Date() } });
}

/** "Cardápio", "Cardápio completo em PDF", "cardapio novo"… */
export const ehNomeDeCardapio = (nome: string) => /^cardapio\b/.test(semAcento(nome));

async function itemDoCardapio(db: Db, clinicaId: string) {
  return acharArquivoPeloNome((await listarBase(db, clinicaId)).filter((i) => i.origem === "arquivo"), NOME_CARDAPIO);
}

/** Os cardápios que estão valendo (vazio = não tem). O principal vem primeiro. */
export async function listarCardapios(db: Db, clinicaId: string): Promise<Cardapio[]> {
  const itens = (await listarBase(db, clinicaId)).filter((i) => i.origem === "arquivo" && i.ativo && ehNomeDeCardapio(i.nome));
  if (!itens.length) return [];
  const [arquivos, marca] = [await itensComArquivo(db, clinicaId), await lerMarca(db, clinicaId)];
  const principal = (n: string) => semAcento(n) === semAcento(NOME_CARDAPIO);
  return itens
    .sort((a, b) => Number(principal(b.nome)) - Number(principal(a.nome)))
    .map((i) => {
      const a = arquivos.get(i.id);
      return { id: i.id, nome: i.nome, texto: i.texto, tipo: !a ? null : a.tipo === "application/pdf" ? "pdf" : "imagem", versao: a?.em.getTime() ?? 0, em: a?.em.toISOString() ?? null, quem: marca?.por?.[i.id] ?? marca?.quem ?? null, arquivoAntigo: !!a && !!marca?.arquivoAntigo?.includes(i.id) };
    });
}
/** O principal (o único, no normal). */
export const lerCardapio = async (db: Db, clinicaId: string): Promise<Cardapio | null> => (await listarCardapios(db, clinicaId))[0] ?? null;

/** "Bebidas" → "Cardápio Bebidas". */
function nomeDoOutro(nome: string) {
  const n = nome.replace(/[[\]|\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!n) throw new Error("Dê um nome para o outro cardápio (ex.: Bebidas).");
  return ehNomeDeCardapio(n) ? n : `${NOME_CARDAPIO} ${n}`;
}

/**
 * Chegou um arquivo: a IA lê e ele entra no lugar do que valia. `trocar` diz qual (padrão: o principal);
 * `outro` é o nome de um cardápio A MAIS. Se a leitura falhar, nada muda.
 */
export async function enviarCardapio(
  db: Db,
  quem: Quem,
  clinicaId: string,
  arquivo: { nome: string; tipo: string; dados: Buffer },
  ler: typeof transcreverAnexo = transcreverAnexo,
  agora = new Date(),
  qual: { trocar?: string; outro?: string } = {},
): Promise<void> {
  if (!TIPOS_ARQUIVO_ENVIAVEL.includes(arquivo.tipo)) throw new Error("Mande o cardápio em PDF ou em foto (JPG, PNG ou WEBP).");
  if (arquivo.dados.length > ARQUIVO_MAX_BYTES) throw new Error("O arquivo passa de 8 MB. Diminua o PDF e tente de novo.");
  if (arquivo.tipo === "application/pdf" && arquivo.dados.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("Esse arquivo não é um PDF de verdade. Salve de novo como PDF e tente outra vez.");
  const antes = await lerMarca(db, clinicaId);
  const dia = await hojeDoCliente(db, clinicaId, agora);
  const envios = antes?.dia === dia ? antes.envios : 0;
  // o limite é para o cliente; a SYN troca quantas vezes precisar
  if (quem.lado === "cliente" && envios >= MAX_ENVIOS_POR_DIA) throw new Error(`O limite é de ${MAX_ENVIOS_POR_DIA} envios por dia. Tente amanhã ou fale com a SYN.`);

  // confere tudo antes de gastar a leitura
  const valendo = await listarCardapios(db, clinicaId);
  const outro = qual.outro === undefined ? null : nomeDoOutro(qual.outro);
  if (outro && valendo.some((c) => semAcento(c.nome) === semAcento(outro))) throw new Error(`Já existe “${outro}”. Use "Trocar" nele ou dê outro nome.`);
  if (outro && valendo.length >= MAX_CARDAPIOS) throw new Error(`Dá para ter até ${MAX_CARDAPIOS} cardápios. Remova um antes.`);
  if (qual.trocar && !valendo.some((c) => c.id === qual.trocar)) throw new Error("Esse cardápio não existe mais. Atualize a página.");

  const texto = await ler(db, arquivo);
  const trocarId = outro ? undefined : (qual.trocar ?? (await itemDoCardapio(db, clinicaId))?.id);
  await receberArquivoDaBase(db, quem.adminId, clinicaId, { nome: outro ?? NOME_CARDAPIO, texto, arquivo, trocarId, iaEnvia: true });
  if (!antes) {
    // primeira vez: os cardápios que a SYN tinha posto à mão param de valer (desligados, não apagados)
    const outros = valendo.filter((c) => c.id !== trocarId).map((c) => c.id);
    if (outros.length) await db.update(baseConhecimento).set({ ativo: false, atualizadoEm: agora }).where(and(eq(baseConhecimento.clinicaId, clinicaId), inArray(baseConhecimento.id, outros)));
  }
  const agoraValem = await listarCardapios(db, clinicaId);
  const mexido = trocarId ?? agoraValem.find((c) => c.nome === (outro ?? NOME_CARDAPIO))?.id;
  const por = Object.fromEntries(agoraValem.map((c) => [c.id, c.id === mexido ? quem.nome : (c.quem ?? "SYN")]));
  await gravarMarca(db, clinicaId, { em: agora.toISOString(), quem: quem.nome, dia, envios: envios + 1, por, arquivoAntigo: antes?.arquivoAntigo?.filter((x) => x !== mexido) });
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
    const itens = (await listarBase(db, c.id)).filter((i) => i.origem === "arquivo" && i.ativo && ehNomeDeCardapio(i.nome));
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

/**
 * Tira um cardápio por completo (28/12/2026, "removi, sai o cardápio todo"): o texto que a IA lê e o arquivo
 * que ela manda. Sendo o último, sai também qualquer sobra chamada "Cardápio…", inclusive em Catálogos. A
 * marca fica, para o painel não trazer o antigo de volta quando subir e para a IA saber que está sem
 * cardápio (`blocoCardapioVale`).
 */
export async function removerCardapio(db: Db, quem: Quem, clinicaId: string, id: string, agora = new Date()) {
  const valendo = await listarCardapios(db, clinicaId);
  const alvo = valendo.find((c) => c.id === id);
  if (!alvo) throw new Error("Esse cardápio não existe mais. Atualize a página.");
  const todos = await db.select({ id: baseConhecimento.id, nome: baseConhecimento.nome }).from(baseConhecimento).where(eq(baseConhecimento.clinicaId, clinicaId));
  const saem = valendo.length > 1 ? [alvo] : todos.filter((i) => ehNomeDeCardapio(i.nome));
  const antes = await lerMarca(db, clinicaId);
  await db.transaction(async (tx) => {
    // o arquivo guardado sai junto (apagar o item apaga o arquivo dele)
    await tx.delete(baseConhecimento).where(and(eq(baseConhecimento.clinicaId, clinicaId), inArray(baseConhecimento.id, saem.map((i) => i.id))));
    await gravarMarca(tx as unknown as Db, clinicaId, { em: agora.toISOString(), quem: quem.nome, dia: antes?.dia ?? "", envios: antes?.envios ?? 0, por: antes?.por, arquivoAntigo: antes?.arquivoAntigo });
  });
  await registrarAuditoria(db, { adminId: quem.adminId, acao: "ia.cardapio.remover", alvo: clinicaId, depois: { quem: quem.nome, lado: quem.lado, itens: saem.map((i) => i.nome) }, sucesso: true });
  avisarTelaMudou();
}

/** Corrige o que a IA leu (ex.: um preço que ela não enxergou direito na foto). */
export async function corrigirCardapio(db: Db, quem: Quem, clinicaId: string, id: string, texto: string) {
  // o formulário manda as quebras de linha como CRLF
  const t = texto.replace(/\r\n?/g, "\n").trim();
  if (!t) throw new Error("O texto está vazio.");
  if (t.length > BASE_MAX_CARACTERES) throw new Error("O texto está grande demais (máx. 80 mil letras).");
  if (!(await listarCardapios(db, clinicaId)).some((c) => c.id === id)) throw new Error("Esse cardápio não existe mais. Atualize a página.");
  await db.update(baseConhecimento).set({ texto: t, atualizadoEm: new Date() }).where(and(eq(baseConhecimento.id, id), eq(baseConhecimento.clinicaId, clinicaId)));
  await valeMaisQueOPrompt(db, clinicaId);
  await registrarAuditoria(db, { adminId: quem.adminId, acao: "ia.cardapio.corrigir", alvo: clinicaId, depois: { quem: quem.nome, lado: quem.lado }, sucesso: true });
  avisarTelaMudou();
}

/**
 * O cardápio adotado valia junto com o prompt. Mudou um preço nele, os dois deixam de bater: daqui para a
 * frente vale o cardápio (29/12/2026; antes, a correção podia perder para o preço antigo do prompt).
 */
async function valeMaisQueOPrompt(db: Db, clinicaId: string, precoMudouEm?: string) {
  const { adotado: _, ...m } = (await lerMarca(db, clinicaId)) ?? { em: new Date().toISOString(), quem: "SYN", dia: "", envios: 0 };
  await gravarMarca(db, clinicaId, precoMudouEm ? { ...m, arquivoAntigo: [...new Set([...(m.arquivoAntigo ?? []), precoMudouEm])] } : m);
}

/** Muda só os preços de algumas linhas (tela Preços, 29/12/2026). O resto do texto fica igual. */
export async function mudarPrecosCardapio(db: Db, quem: Quem, clinicaId: string, id: string, mudancas: MudancaPreco[]) {
  const c = (await listarCardapios(db, clinicaId)).find((x) => x.id === id);
  if (!c) throw new Error("Esse cardápio não existe mais. Atualize a página.");
  const texto = trocarPrecos(c.texto, mudancas);
  if (texto === c.texto) throw new Error("Nenhum preço mudou.");
  // só grava se o texto ainda for o que foi lido: duas pessoas salvando juntas não se atropelam
  const [ok] = await db
    .update(baseConhecimento)
    .set({ texto, atualizadoEm: new Date() })
    .where(and(eq(baseConhecimento.id, id), eq(baseConhecimento.clinicaId, clinicaId), eq(baseConhecimento.texto, c.texto)))
    .returning({ id: baseConhecimento.id });
  if (!ok) throw new Error("O cardápio mudou enquanto você editava. Atualize a página e tente de novo.");
  await valeMaisQueOPrompt(db, clinicaId, id);
  const novas = texto.split("\n");
  await registrarAuditoria(db, { adminId: quem.adminId, acao: "ia.cardapio.precos", alvo: clinicaId, antes: mudancas.map((m) => m.texto), depois: { quem: quem.nome, lado: quem.lado, linhas: mudancas.map((m) => novas[m.linha]) }, sucesso: true });
  avisarTelaMudou();
}

/**
 * Vai para a IA DEPOIS do prompt: com cardápio mandado por esta tela, é ele que vale. Assim um preço
 * antigo que tenha ficado escrito no prompt não ganha do cardápio novo.
 */
export async function blocoCardapioVale(db: Db, clinicaId: string): Promise<string> {
  const marca = await lerMarca(db, clinicaId);
  if (!marca) return "";
  const cardapios = await listarCardapios(db, clinicaId);
  const nomes = cardapios.map((c) => c.nome);
  if (!nomes.length)
    return [
      "SEM CARDÁPIO NO MOMENTO: o cardápio da empresa foi retirado e o novo ainda não chegou.",
      "- Não informe preço, sabor, ingrediente nem tamanho dos itens do cardápio, nem de memória nem repetindo o que já foi dito nesta conversa. Não invente.",
      "- Não prometa mandar o cardápio nem mande arquivo no lugar dele. Diga que ele está sendo atualizado e que a equipe passa essa informação.",
      "- O resto continua valendo: rodízio, promoções, horários, endereço, taxa de entrega e reservas, como estão nas instruções da empresa.",
    ].join("\n");
  // o que já estava no ar (adotado) foi conferido junto com o prompt: os dois continuam valendo juntos
  if (marca.adotado) return "";
  const varios = nomes.length > 1;
  return [
    varios
      ? `CARDÁPIO QUE VALE: estes itens da base de dados são os cardápios atuais da empresa, e valem todos juntos: ${nomes.map((n) => `"### ${n}"`).join(", ")}.`
      : `CARDÁPIO QUE VALE: o item "### ${nomes[0]}" da base de dados é o cardápio atual da empresa.`,
    "- Produtos, sabores, ingredientes, tamanhos e preços: use sempre os do cardápio. Se as instruções da empresa trouxerem outro preço ou outro item, ignore o delas. Item que está nas instruções e não está no cardápio saiu: não ofereça.",
    "- Continuam valendo as instruções da empresa sobre rodízio, promoções, happy hour, aniversário, taxa de entrega, horários e sobre quando falar ou não falar de preço.",
    "- Onde estiver [ilegível], com ou sem explicação, não adivinhe nem mostre isso à pessoa: diga que a equipe confirma.",
    varios ? "- Pediram o cardápio: mande todos os arquivos de cardápio; se quiserem só uma parte (ex.: bebidas), mande só o dela." : `- Pediram o cardápio: mande o arquivo "${nomes[0]}".`,
    ...(cardapios.some((c) => c.arquivoAntigo) ? ["- Alguns preços mudaram e o arquivo do cardápio ainda mostra os antigos. Ao mandar o arquivo, avise em uma frase que alguns preços foram atualizados e que você informa o valor certo de qualquer item. Vale sempre o preço do texto da base de dados."] : []),
  ].join("\n");
}
