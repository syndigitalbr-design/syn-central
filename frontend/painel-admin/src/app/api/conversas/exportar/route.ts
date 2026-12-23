import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clinicas, recursosControle } from "@/db/schema";
import { adminAtual } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/auditoria";
import { listarContatos } from "@/lib/conversas";
import { ehGrupo, nomeDoContato, numeroVisivel } from "@/lib/nome-contato";
import { dataHora } from "@/lib/formato";
import { exportarConversas, MAX_CONTATOS_EXPORTAR } from "@/lib/exportar-conversas";

const UUID = /^[0-9a-f-]{36}$/i;
/** Os contatos que podem ser exportados (os 500 mais recentes), para a janela do Exportar. */
export async function GET(req: Request) {
  const admin = await adminAtual();
  if (!admin) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const tipo = q.get("tipo");
  const id = q.get("id") ?? "";
  if ((tipo !== "clinica" && tipo !== "recurso") || !UUID.test(id)) return Response.json({ erro: "Pedido inválido." }, { status: 400 });
  const { areaDoCaminho } = await import("@/lib/auth/areas");
  const area = areaDoCaminho(tipo === "clinica" ? "/clinicas" : "/controle");
  if (area && admin.areasBloqueadas.includes(area)) return Response.json({ erro: "Você não tem acesso a esta área." }, { status: 403 });
  const so = q.get("so");
  const l = await listarContatos(await db(), { tipo, id }, 500, { so: so === "contatos" || so === "grupos" ? so : undefined, semFoto: true });
  return Response.json(
    {
      contatos: l.map((c) => ({
        id: c.id,
        nome: nomeDoContato(c),
        sub: c.grupoSyn ? "Grupo da SYN" : ehGrupo(c.telefone) ? "Grupo do WhatsApp" : numeroVisivel(c.telefone),
        total: c.total,
        ultima: c.ultimaEm ? dataHora(c.ultimaEm) : null,
        grupo: !!c.grupoSyn || ehGrupo(c.telefone),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Exportar conversas (10/12/2026): devolve o arquivo (.txt ou .json) com a transcrição dos contatos
 * escolhidos em Conversas. Só para quem está logado no admin; só sai conversa daquele dono.
 */
export async function POST(req: Request) {
  const admin = await adminAtual();
  if (!admin) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  try {
    const b = (await req.json()) as { dono?: { tipo?: string; id?: string }; ids?: unknown; formato?: string };
    const tipo = b.dono?.tipo === "recurso" ? "recurso" : b.dono?.tipo === "clinica" ? "clinica" : null;
    const id = typeof b.dono?.id === "string" ? b.dono.id : "";
    const ids = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)) : [];
    if (!tipo || !/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ erro: "Pedido inválido." }, { status: 400 });
    if (!ids.length) return Response.json({ erro: "Escolha pelo menos um contato." }, { status: 400 });
    if (ids.length > MAX_CONTATOS_EXPORTAR) return Response.json({ erro: `No máximo ${MAX_CONTATOS_EXPORTAR} contatos por vez.` }, { status: 400 });
    // quem tem a área bloqueada (Configurações → Acessos) não exporta dela
    const { areaDoCaminho } = await import("@/lib/auth/areas");
    const area = areaDoCaminho(tipo === "clinica" ? "/clinicas" : "/controle");
    if (area && admin.areasBloqueadas.includes(area)) return Response.json({ erro: "Você não tem acesso a esta área." }, { status: 403 });
    const banco = await db();
    const [d] =
      tipo === "clinica"
        ? await banco.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, id))
        : await banco.select({ nome: recursosControle.nome }).from(recursosControle).where(eq(recursosControle.id, id));
    if (!d) return Response.json({ erro: "Não encontrado." }, { status: 404 });
    const r = await exportarConversas(banco, { tipo, id }, d.nome, ids, b.formato === "json" ? "json" : "txt");
    await registrarAuditoria(banco, { adminId: admin.id, acao: "conversas.exportar", alvo: id, depois: { contatos: r.contatos, mensagens: r.mensagens, formato: b.formato }, sucesso: true });
    return new Response(r.conteudo, {
      headers: {
        "Content-Type": r.tipo,
        "Content-Disposition": `attachment; filename="${r.nomeArquivo}"`,
        "X-Contatos": String(r.contatos),
        "X-Mensagens": String(r.mensagens),
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não deu para exportar." }, { status: 400 });
  }
}
