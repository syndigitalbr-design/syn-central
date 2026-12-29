import type { Db } from "@/db";
import { corrigirCardapio, enviarCardapio, listarCardapios, removerCardapio } from "./cardapio";
import type { Quem } from "./catalogos";
import { lerArquivoDaBase } from "./ia-contexto";
import { respostaDoArquivo } from "./resposta-pdf";
import { ARQUIVO_MAX_BYTES } from "./transcrever";

/** O que a tela Cardápio pede, igual no painel do cliente e no admin. Quem chama já conferiu o login e a empresa. */
export async function mudarCardapio(entrada: Request | FormData, db: Db, quem: Quem, clinicaId: string): Promise<Response> {
  try {
    const form = entrada instanceof Request ? await entrada.formData() : entrada;
    const acao = form.get("acao");
    const id = String(form.get("id") ?? "");
    if (acao === "remover") {
      await removerCardapio(db, quem, clinicaId, id);
      const sobrou = (await listarCardapios(db, clinicaId)).length > 0;
      return Response.json({ ok: `Cardápio removido por completo. ${sobrou ? "A IA continua com o que ficou aqui." : "Até entrar outro, a IA não fala os preços dos itens e diz que o cardápio está sendo atualizado."}` });
    }
    if (acao === "corrigir") {
      await corrigirCardapio(db, quem, clinicaId, id, String(form.get("texto") ?? ""));
      return Response.json({ ok: "Salvo. A IA já usa na próxima resposta." });
    }
    const a = form.get("arquivo");
    if (!(a instanceof File) || !a.size) return Response.json({ erro: "Escolha o arquivo do cardápio." }, { status: 400 });
    if (a.size > ARQUIVO_MAX_BYTES) return Response.json({ erro: "O arquivo passa de 8 MB. Diminua o PDF e tente de novo." }, { status: 400 });
    await enviarCardapio(db, quem, clinicaId, { nome: a.name, tipo: a.type, dados: Buffer.from(await a.arrayBuffer()) }, undefined, undefined, { trocar: id || undefined, outro: form.has("outro") ? String(form.get("outro")) : undefined });
    return Response.json({ ok: "Cardápio novo no ar! A IA já responde e manda por ele. Confira abaixo se os preços foram lidos certo. Rodízio, bordas, entrega e promoções ficam na tela Preços." });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não deu para enviar." }, { status: 400 });
  }
}

/** O arquivo de um cardápio, para mostrar na tela (`?id=`). Só cardápio: outro item da base não sai por aqui. */
export async function verCardapio(req: Request, db: Db, clinicaId: string): Promise<Response> {
  const id = new URL(req.url).searchParams.get("id");
  const c = (await listarCardapios(db, clinicaId)).find((x) => x.id === id);
  return respostaDoArquivo(c ? await lerArquivoDaBase(db, clinicaId, c.id) : null);
}
