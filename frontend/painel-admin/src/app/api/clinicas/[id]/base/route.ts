import { db } from "@/db";
import { adminAtual } from "@/lib/auth/sessao";
import { adicionarNaBase, guardarArquivoDaBase } from "@/lib/ia-contexto";
import { ARQUIVO_MAX_BYTES, transcreverAnexo } from "@/lib/transcrever";

/**
 * Anexar arquivo na base de dados do cliente. PDF/imagem: a IA lê e guarda o texto.
 * Rota própria (não ação de formulário) porque arquivos passam do limite de 1 MB das ações.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/clinicas/[id]/base">) {
  const admin = await adminAtual();
  if (!admin) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  if (admin.papel === "leitura") return Response.json({ erro: "Seu acesso é só de leitura." }, { status: 403 });
  const { id } = await ctx.params;
  try {
    const form = await req.formData();
    const arquivo = form.get("arquivo");
    if (!(arquivo instanceof File) || !arquivo.size) return Response.json({ erro: "Escolha um arquivo." }, { status: 400 });
    if (arquivo.size > ARQUIVO_MAX_BYTES) return Response.json({ erro: "Arquivo grande demais (máx. 8 MB)." }, { status: 400 });
    const banco = await db();
    const dados = Buffer.from(await arquivo.arrayBuffer());
    const texto = await transcreverAnexo(banco, { nome: arquivo.name, tipo: arquivo.type, dados });
    const nome = String(form.get("nome") ?? "").trim() || arquivo.name.replace(/\.[^.]+$/, "");
    const baseId = await adicionarNaBase(banco, admin.id, id, { nome, texto, origem: "arquivo", arquivoTipo: arquivo.type || undefined, arquivoBytes: arquivo.size });
    // 18/12/2026: guarda também o original (PDF/imagem), para a IA poder mandar ao contato
    const guardou = await guardarArquivoDaBase(banco, id, baseId, { nome: arquivo.name, tipo: arquivo.type, dados });
    return Response.json({
      ok: `“${nome}” entrou na base de dados. Confira abaixo o texto que a IA leu.${guardou ? " Para a IA mandar o arquivo quando pedirem, marque “A IA pode mandar o arquivo”." : ""}`,
    });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não deu para anexar." }, { status: 400 });
  }
}
