import { lerChave } from "./integracoes/chaves";
import { criarClienteIa, type ClienteIa } from "./simulador";
import type { Db } from "@/db";

/**
 * Anexo da base de dados → texto (24/11/2026). PDF e imagem (foto do cardápio, tabela de preços…)
 * são lidos pela Claude uma vez, ao anexar; o texto fica guardado e pode ser corrigido na tela.
 * Arquivo de texto (.txt, .md, .csv) entra direto, sem IA.
 */
export const ARQUIVO_MAX_BYTES = 8 * 1024 * 1024;
const IMAGENS = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
const TEXTOS = ["text/plain", "text/markdown", "text/csv"];
const MODELO_LEITURA = "claude-haiku-5-5";

const PEDIDO =
  "Transcreva FIELMENTE todo o conteúdo deste arquivo em texto simples, em português, para servir de base de dados de um atendente. " +
  "Mantenha todos os nomes, preços, quantidades, horários, endereços e observações, na mesma ordem. Use listas quando ajudar. " +
  "Em PDF com mais de uma página, comece cada uma com a linha '## Página N: assunto dela' (N = a posição no arquivo) e use '### ' para as seções. " +
  "Em cardápio ou tabela, uma linha por item, com nome, preço de cada tamanho, ingredientes e observações. " +
  "Se um nome ou preço estiver ilegível, olhe de novo com calma; se não der mesmo, escreva no lugar dele [ilegível: o que falta e por que não deu para ler], por exemplo [ilegível: nome do prato, coberto pela foto]. Nunca adivinhe. " +
  "Não resuma, não invente e não comente: devolva só o conteúdo.";

export type Anexo = { nome: string; tipo: string; dados: Buffer };

export async function transcreverAnexo(db: Db, a: Anexo, criar: (k: string) => ClienteIa = criarClienteIa): Promise<string> {
  if (a.dados.length > ARQUIVO_MAX_BYTES) throw new Error("Arquivo grande demais (máx. 8 MB).");
  const tipo = a.tipo || (a.nome.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
  if (TEXTOS.includes(tipo) || /\.(txt|md|csv)$/i.test(a.nome)) return a.dados.toString("utf8");
  const ehPdf = tipo === "application/pdf";
  const ehImagem = (IMAGENS as readonly string[]).includes(tipo);
  if (!ehPdf && !ehImagem) throw new Error("Tipo de arquivo não aceito. Use PDF, imagem (JPG, PNG, WEBP) ou texto (.txt).");
  if (ehImagem && a.dados.length > 5 * 1024 * 1024) throw new Error("Imagem grande demais (máx. 5 MB). Tire a foto com menos resolução.");
  const chave = await lerChave(db, "ANTHROPIC_API_KEY");
  if (!chave) throw new Error("Falta a chave da Anthropic em Configurações → APIs (a IA lê o arquivo).");
  const data = a.dados.toString("base64");
  const bloco = ehPdf
    ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data } }
    : { type: "image" as const, source: { type: "base64" as const, media_type: tipo as (typeof IMAGENS)[number], data } };
  const r = await criar(chave).beta.messages.create({
    model: MODELO_LEITURA,
    max_tokens: 16_000,
    messages: [{ role: "user", content: [bloco, { type: "text", text: PEDIDO }] }],
  });
  // cortado no meio: melhor recusar do que a IA atender com meio cardápio (28/12/2026)
  if (r.stop_reason === "max_tokens") throw new Error("O arquivo tem texto demais para ler de uma vez. Divida em dois arquivos.");
  const texto = r.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("")
    .trim();
  if (!texto) throw new Error("A IA não conseguiu ler o arquivo. Tente outro formato ou digite o conteúdo.");
  return texto;
}
