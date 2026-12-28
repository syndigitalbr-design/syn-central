import { db } from "@/db";
import { adminAtual } from "@/lib/auth/sessao";
import { receberFormCatalogo } from "@/lib/catalogos";
import { lerArquivoDaBase } from "@/lib/ia-contexto";
import { respostaDoArquivo } from "@/lib/resposta-pdf";

/** A SYN cuida dos catálogos de um cliente (a mesma lista que ele vê no painel dele). */
export async function POST(req: Request, ctx: RouteContext<"/api/clinicas/[id]/catalogos">) {
  const admin = await adminAtual();
  if (!admin) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  if (admin.papel === "leitura") return Response.json({ erro: "Seu acesso é só de leitura." }, { status: 403 });
  const { id } = await ctx.params;
  try {
    return Response.json({ ok: await receberFormCatalogo(await db(), { adminId: admin.id, nome: admin.nome, lado: "admin" }, id, await req.formData()) });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não deu para salvar." }, { status: 400 });
  }
}

export async function GET(req: Request, ctx: RouteContext<"/api/clinicas/[id]/catalogos">) {
  if (!(await adminAtual())) return new Response("Entre de novo no painel.", { status: 401 });
  const { id } = await ctx.params;
  return respostaDoArquivo(await lerArquivoDaBase(await db(), id, new URL(req.url).searchParams.get("id") ?? ""));
}
