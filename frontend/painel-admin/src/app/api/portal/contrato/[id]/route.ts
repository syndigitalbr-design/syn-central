import { db } from "@/db";
import { clienteAtual } from "@/lib/cliente/sessao";
import { guardarArquivo } from "@/lib/contratos/contratos";
import { avisoReal } from "@/lib/contratos/avisar";

/** O CLIENTE envia o PDF do contrato assinado no gov.br (só do contrato da empresa dele). */
export async function POST(req: Request, ctx: RouteContext<"/api/portal/contrato/[id]">) {
  const c = await clienteAtual();
  if (!c) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const form = await req.formData();
    const arquivo = form.get("arquivo");
    if (!(arquivo instanceof File) || !arquivo.size) return Response.json({ erro: "Escolha o PDF assinado." }, { status: 400 });
    const banco = await db();
    await guardarArquivo(banco, { clinicaId: c.clinicaId }, id, { nome: arquivo.name, tipo: arquivo.type || "application/pdf", dados: Buffer.from(await arquivo.arrayBuffer()), papel: "assinado" }, avisoReal(banco));
    return Response.json({ ok: "Recebemos o contrato assinado. Obrigado! A equipe da SYN já foi avisada." });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não deu para enviar." }, { status: 400 });
  }
}
