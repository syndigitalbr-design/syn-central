import { db } from "@/db";
import { catalogosLigados, receberFormCatalogo } from "@/lib/catalogos";
import { clienteAtual } from "@/lib/cliente/sessao";
import { lerArquivoDaBase } from "@/lib/ia-contexto";
import { respostaDoArquivo } from "@/lib/resposta-pdf";

/** O CLIENTE cuida dos catálogos DELE (sempre a empresa da sessão; o navegador não escolhe). */
export async function POST(req: Request) {
  const c = await clienteAtual();
  if (!c) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  try {
    const banco = await db();
    if (!(await catalogosLigados(banco, c.clinicaId))) return Response.json({ erro: "A tela Catálogos não está ligada para a sua empresa." }, { status: 403 });
    return Response.json({ ok: await receberFormCatalogo(banco, { adminId: null, nome: c.nome, lado: c.admin ? "admin" : "cliente" }, c.clinicaId, await req.formData()) });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não deu para salvar." }, { status: 400 });
  }
}

/** Abre o PDF de um catálogo (?id=). Só catálogo: a base da SYN não aparece para o cliente. */
export async function GET(req: Request) {
  const c = await clienteAtual();
  if (!c) return new Response("Entre de novo no painel.", { status: 401 });
  const banco = await db();
  const { listarCatalogos } = await import("@/lib/catalogos");
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const meu = (await listarCatalogos(banco, c.clinicaId)).some((x) => x.id === id);
  return respostaDoArquivo(meu ? await lerArquivoDaBase(banco, c.clinicaId, id) : null);
}
