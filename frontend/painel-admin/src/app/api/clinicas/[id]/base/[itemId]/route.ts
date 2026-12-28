import { db } from "@/db";
import { adminAtual } from "@/lib/auth/sessao";
import { lerArquivoDaBase } from "@/lib/ia-contexto";
import { respostaDoArquivo } from "@/lib/resposta-pdf";

/** Mostra na tela o arquivo original de um item da base (PDF ou imagem), só para quem está no painel (28/12/2026). */
export async function GET(_req: Request, ctx: RouteContext<"/api/clinicas/[id]/base/[itemId]">) {
  if (!(await adminAtual())) return new Response("Entre de novo no painel.", { status: 401 });
  const { id, itemId } = await ctx.params;
  return respostaDoArquivo(await lerArquivoDaBase(await db(), id, itemId));
}
