import { db } from "@/db";
import { clienteAtual } from "@/lib/cliente/sessao";
import { lerArquivo } from "@/lib/contratos/contratos";

/** O cliente baixa um arquivo do contrato DA EMPRESA DELE. */
export async function GET(_req: Request, ctx: RouteContext<"/api/portal/contrato/arquivo/[arquivoId]">) {
  const c = await clienteAtual();
  if (!c) return new Response("Entre de novo no painel.", { status: 401 });
  const { arquivoId } = await ctx.params;
  try {
    const a = await lerArquivo(await db(), { clinicaId: c.clinicaId }, arquivoId);
    return new Response(new Uint8Array(a.dados), {
      headers: { "content-type": a.tipo, "content-disposition": `attachment; filename="${encodeURIComponent(a.nome)}"`, "cache-control": "no-store" },
    });
  } catch {
    return new Response("Arquivo não encontrado.", { status: 404 });
  }
}
