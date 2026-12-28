import { db } from "@/db";
import { adminAtual } from "@/lib/auth/sessao";
import { lerArquivoDaBase } from "@/lib/ia-contexto";

/** Mostra na tela o arquivo original de um item da base (PDF ou imagem), só para quem está no painel (28/12/2026). */
export async function GET(_req: Request, ctx: RouteContext<"/api/clinicas/[id]/base/[itemId]">) {
  if (!(await adminAtual())) return new Response("Entre de novo no painel.", { status: 401 });
  const { id, itemId } = await ctx.params;
  const a = await lerArquivoDaBase(await db(), id, itemId);
  if (!a) return new Response("Arquivo não encontrado.", { status: 404 });
  return new Response(new Uint8Array(a.dados), {
    headers: {
      "content-type": a.tipo,
      "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
