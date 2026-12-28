import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clinicas } from "@/db/schema";
import { adminAtual } from "@/lib/auth/sessao";
import { ehNomeDeCardapio } from "@/lib/cardapio";
import { mudarCardapio } from "@/lib/cardapio-rota";
import { temExclusiva } from "@/lib/exclusivos";
import { receberArquivoDaBase } from "@/lib/ia-contexto";
import { ARQUIVO_MAX_BYTES, transcreverAnexo } from "@/lib/transcrever";

/**
 * Anexar arquivo na base de dados do cliente. PDF/imagem: a IA lê e guarda o texto.
 * Com `trocarId`, troca o arquivo e o texto daquele item (28/12/2026).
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
    const nome = String(form.get("nome") ?? "").trim() || arquivo.name.replace(/\.[^.]+$/, "");
    // cliente com a tela Cardápio: cardápio anexado por aqui também vira O cardápio (28/12/2026)
    if (!form.get("trocarId") && ehNomeDeCardapio(nome)) {
      const [c] = await banco.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, id));
      if (c && temExclusiva(c.nome, "cardapio")) return mudarCardapio(form, banco, { adminId: admin.id, nome: admin.nome, lado: "admin" }, id);
    }
    const dados = Buffer.from(await arquivo.arrayBuffer());
    const texto = await transcreverAnexo(banco, { nome: arquivo.name, tipo: arquivo.type, dados });
    const r = await receberArquivoDaBase(banco, admin.id, id, {
      nome,
      texto,
      arquivo: { nome: arquivo.name, tipo: arquivo.type, dados },
      trocarId: String(form.get("trocarId") ?? "") || undefined,
      iaEnvia: form.has("perguntouEnvio") ? form.get("iaEnvia") === "on" : undefined,
    });
    return Response.json({
      ok: `“${r.nome}” ${r.trocou ? "foi trocado pelo arquivo novo" : "entrou na base de dados"}. A IA já usa${r.iaEnvia ? " e manda este arquivo quando pedirem" : ""}. Confira os preços no texto que ela leu.`,
    });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não deu para anexar." }, { status: 400 });
  }
}
