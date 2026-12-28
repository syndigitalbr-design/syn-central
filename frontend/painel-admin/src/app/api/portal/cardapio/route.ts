import { db } from "@/db";
import { corrigirCardapio, enviarCardapio, lerCardapio } from "@/lib/cardapio";
import { clienteAtual } from "@/lib/cliente/sessao";
import { temExclusiva } from "@/lib/exclusivos";
import { lerArquivoDaBase } from "@/lib/ia-contexto";
import { respostaDoArquivo } from "@/lib/resposta-pdf";
import { ARQUIVO_MAX_BYTES } from "@/lib/transcrever";

/** O CLIENTE manda o cardápio DELE (sempre a empresa da sessão; o navegador não escolhe). */
export async function POST(req: Request) {
  const c = await clienteAtual();
  if (!c) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  if (!temExclusiva(c.clinicaNome, "cardapio")) return Response.json({ erro: "A tela Cardápio não está ligada para a sua empresa." }, { status: 403 });
  const quem = { adminId: null, nome: c.nome, lado: c.admin ? ("admin" as const) : ("cliente" as const) };
  try {
    const banco = await db();
    const form = await req.formData();
    if (form.get("acao") === "corrigir") {
      await corrigirCardapio(banco, quem, c.clinicaId, String(form.get("texto") ?? ""));
      return Response.json({ ok: "Salvo. A IA já usa na próxima resposta." });
    }
    const a = form.get("arquivo");
    if (!(a instanceof File) || !a.size) return Response.json({ erro: "Escolha o arquivo do cardápio." }, { status: 400 });
    if (a.size > ARQUIVO_MAX_BYTES) return Response.json({ erro: "O arquivo passa de 8 MB. Diminua o PDF e tente de novo." }, { status: 400 });
    await enviarCardapio(banco, quem, c.clinicaId, { nome: a.name, tipo: a.type, dados: Buffer.from(await a.arrayBuffer()) });
    return Response.json({ ok: "Cardápio novo no ar! A IA já responde e manda por ele. Confira abaixo se os preços foram lidos certo." });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não deu para enviar." }, { status: 400 });
  }
}

/** Mostra o cardápio atual na tela. Só ele: o resto da base da SYN não aparece para o cliente. */
export async function GET() {
  const c = await clienteAtual();
  if (!c) return new Response("Entre de novo no painel.", { status: 401 });
  const banco = await db();
  const atual = temExclusiva(c.clinicaNome, "cardapio") ? await lerCardapio(banco, c.clinicaId) : null;
  return respostaDoArquivo(atual ? await lerArquivoDaBase(banco, c.clinicaId, atual.id) : null);
}
