import { db } from "@/db";
import { adminAtual } from "@/lib/auth/sessao";
import { lerArquivo } from "@/lib/contratos/contratos";

/** Admin baixa um arquivo do contrato (decifrado na hora, só para quem tem acesso aos contratos). */
export async function GET(_req: Request, ctx: RouteContext<"/api/contratos/arquivo/[arquivoId]">) {
  const admin = await adminAtual();
  if (!admin) return new Response("Entre de novo no painel.", { status: 401 });
  const { arquivoId } = await ctx.params;
  try {
    const a = await lerArquivo(await db(), { adminId: admin.id }, arquivoId);
    return new Response(new Uint8Array(a.dados), {
      headers: {
        "content-type": a.tipo,
        "content-disposition": `attachment; filename="${encodeURIComponent(a.nome)}"`,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "Arquivo não encontrado.", { status: 404 });
  }
}
