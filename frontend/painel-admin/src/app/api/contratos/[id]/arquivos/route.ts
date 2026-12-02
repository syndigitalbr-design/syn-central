import { db } from "@/db";
import { adminAtual } from "@/lib/auth/sessao";
import { guardarArquivo } from "@/lib/contratos/contratos";
import { avisoReal } from "@/lib/contratos/avisar";

/** Admin envia um arquivo do contrato (anexo qualquer, ou o PDF assinado). Fica cifrado. */
export async function POST(req: Request, ctx: RouteContext<"/api/contratos/[id]/arquivos">) {
  const admin = await adminAtual();
  if (!admin) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  if (admin.papel === "leitura") return Response.json({ erro: "Seu acesso é só de leitura." }, { status: 403 });
  const { id } = await ctx.params;
  try {
    const form = await req.formData();
    const arquivo = form.get("arquivo");
    if (!(arquivo instanceof File) || !arquivo.size) return Response.json({ erro: "Escolha um arquivo." }, { status: 400 });
    const papel = form.get("papel") === "assinado" ? "assinado" : "anexo";
    const banco = await db();
    await guardarArquivo(banco, { adminId: admin.id }, id, { nome: arquivo.name, tipo: arquivo.type, dados: Buffer.from(await arquivo.arrayBuffer()), papel }, avisoReal(banco));
    return Response.json({ ok: papel === "assinado" ? "Contrato assinado guardado." : `“${arquivo.name}” guardado (cifrado).` });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não deu para enviar." }, { status: 400 });
  }
}
