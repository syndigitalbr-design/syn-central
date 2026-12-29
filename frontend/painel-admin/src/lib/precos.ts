import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, preferencias } from "@/db/schema";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import type { Quem } from "./catalogos";
import { lerReais } from "./dinheiro";
import { reais } from "./formato";
import { CHAVES, GRUPOS, precosDoPrompt, type Grupo, type ItemPreco, type Precos } from "./precos-texto";

/**
 * PREÇOS (29/12/2026, pedido do Breno para a Rock's): o dono muda sozinho o rodízio, as bordas e
 * adicionais, a taxa de entrega e as promoções, sem mexer no prompt. Enquanto ele não salva nada, vale o
 * prompt e a tela abre preenchida com o que está lá. Depois de salvar, vai um bloco DEPOIS do prompt
 * (blocoPrecos) que vale mais do que ele. Os preços do cardápio ficam no próprio cardápio (cardapio.ts).
 */
export const MAX_ITENS = 60;
type Guardado = { em: string; quem: string; grupos: Precos };
export type TelaPrecos = { grupos: Precos; em: string | null; quem: string | null };

const chave = (clinicaId: string) => `precos:${clinicaId}`;

async function guardado(db: Db, clinicaId: string): Promise<Guardado | null> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  return (p?.v as Guardado | undefined) ?? null;
}

/** O que a tela mostra: o que o dono salvou ou, antes disso, o que está no prompt publicado. */
export async function lerPrecos(db: Db, clinicaId: string): Promise<TelaPrecos> {
  const g = await guardado(db, clinicaId);
  if (g) return g;
  const [ia] = await db.select({ prompt: clinicaIa.prompt }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  return { grupos: precosDoPrompt(ia?.prompt ?? ""), em: null, quem: null };
}

const limpo = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

function lerGrupo(g: Grupo, bruto: unknown): ItemPreco[] {
  const lista = (Array.isArray(bruto) ? bruto : []) as Record<string, unknown>[];
  if (lista.length > MAX_ITENS) throw new Error(`Dá para ter até ${MAX_ITENS} linhas em ${GRUPOS[g].titulo}.`);
  return lista.flatMap((i) => {
    const [nome, detalhe, digitado] = [limpo(i?.nome, 160), limpo(i?.detalhe, 400), limpo(i?.valor, 20)];
    if (!nome && !detalhe && !digitado) return [];
    if (!nome) throw new Error(`Em ${GRUPOS[g].titulo}, falta o nome de uma linha.`);
    const v = lerReais(digitado);
    if (v !== null && (Number.isNaN(v) || v < 0 || v > 100_000)) throw new Error(`Não entendi o valor de “${nome}”. Use só números, por exemplo 74,90.`);
    if (g === "entrega" && v === null) throw new Error(`Falta a taxa de “${nome}”. Se a entrega for grátis, escreva 0.`);
    return [{ nome, detalhe, valor: v === null ? null : Math.round(v * 100) }];
  });
}

/** `em` = a versão que a tela abriu (null = nunca salvo). Se outra pessoa salvou depois, não passa por cima. */
export async function salvarPrecos(db: Db, quem: Quem, clinicaId: string, bruto: unknown, em: string | null, agora = new Date()) {
  const veio = (bruto && typeof bruto === "object" ? bruto : null) as Record<string, unknown> | null;
  if (!veio || CHAVES.some((g) => !Array.isArray(veio[g]))) throw new Error("Não consegui ler a tela. Atualize a página e tente de novo.");
  const novos = Object.fromEntries(CHAVES.map((g) => [g, lerGrupo(g, veio[g])])) as Record<Grupo, ItemPreco[]>;
  const antes = await lerPrecos(db, clinicaId);
  if (antes.em !== em) throw new Error(`${antes.quem ?? "Outra pessoa"} mudou os preços enquanto você editava. Atualize a página para ver e tente de novo.`);
  // quadro que nunca teve nada e continua vazio não apaga o que estiver nas instruções
  const grupos = Object.fromEntries(CHAVES.map((g) => [g, novos[g].length || antes.grupos[g] ? novos[g] : null])) as Precos;
  const valor: Guardado = { em: agora.toISOString(), quem: quem.nome, grupos };
  await db.insert(preferencias).values({ chave: chave(clinicaId), valor }).onConflictDoUpdate({ target: preferencias.chave, set: { valor, atualizadoEm: agora } });
  await registrarAuditoria(db, { adminId: quem.adminId, acao: "ia.precos", alvo: clinicaId, antes: antes.grupos, depois: { quem: quem.nome, lado: quem.lado, ...grupos }, sucesso: true });
  avisarTelaMudou();
}

const linha = (i: ItemPreco) => {
  const preco = i.valor === null ? "" : i.valor === 0 ? "grátis" : reais(i.valor).replace(/\s/g, " ");
  return `- ${i.nome}${preco || i.detalhe ? ": " : ""}${[preco, i.detalhe].filter(Boolean).join(", ")}`;
};

/** Vai para a IA depois do prompt e do cardápio ("" = o dono ainda não salvou nada na tela Preços). */
export async function blocoPrecos(db: Db, clinicaId: string): Promise<string> {
  const g = await guardado(db, clinicaId);
  const valem = g ? CHAVES.filter((k) => g.grupos[k]) : [];
  if (!g || !valem.length) return "";
  return [
    "PREÇOS E CONDIÇÕES QUE VALEM AGORA (a própria empresa atualiza no painel): nos assuntos abaixo, estas listas valem mais do que as instruções da empresa e do que o cardápio.",
    "- Valor, dia, horário ou condição diferente nas instruções ou em mensagens antigas desta conversa: ignore e use o daqui.",
    "- Item desses assuntos que está nas instruções e não está na lista saiu: não ofereça nem informe o preço dele.",
    "- O resto das instruções continua valendo, e as DATAS ESPECIAIS também.",
    ...valem.flatMap((k) => [
      "",
      `${GRUPOS[k].titulo}:`,
      ...(g.grupos[k]!.length ? g.grupos[k]!.map(linha) : ["- Nada no momento. Se perguntarem, diga que a equipe confirma."]),
      ...(k === "entrega" && g.grupos[k]!.length ? ["- Lugar que não está nesta lista: diga que a equipe confirma a taxa."] : []),
    ]),
  ].join("\n");
}
