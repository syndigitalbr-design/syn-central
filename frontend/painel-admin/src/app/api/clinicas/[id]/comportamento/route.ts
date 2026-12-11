import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clinicas } from "@/db/schema";
import { adminAtual } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/auditoria";
import { analisarComportamento, MAX_TEXTO_ANALISE } from "@/lib/comportamento-analise";

/**
 * Aba IA → Comportamento → "🧠 Analisar conversas" (10/12/2026): a IA lê as conversas (texto colado,
 * arquivo exportado ou as últimas do painel) e devolve as opções que combinam. Não salva nada: a tela
 * marca as caixinhas e quem decide é o "Salvar comportamento". Rota própria: o texto passa de 1 MB.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/clinicas/[id]/comportamento">) {
  const admin = await adminAtual();
  if (!admin) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  if (admin.papel === "leitura") return Response.json({ erro: "Seu acesso é só de leitura." }, { status: 403 });
  if (admin.areasBloqueadas.includes("clinicas")) return Response.json({ erro: "Você não tem acesso a esta área." }, { status: 403 });
  const { id } = await ctx.params;
  try {
    const b = (await req.json()) as { texto?: unknown; doPainel?: unknown };
    const banco = await db();
    const [c] = await banco.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, id));
    if (!c) return Response.json({ erro: "Cliente não encontrado." }, { status: 404 });
    let texto = typeof b.texto === "string" ? b.texto.slice(0, MAX_TEXTO_ANALISE) : "";
    if (b.doPainel === true) {
      // as 30 conversas mais recentes deste cliente (só contatos, sem grupos), no mesmo formato do exportar
      const { listarContatos } = await import("@/lib/conversas");
      const { exportarConversas } = await import("@/lib/exportar-conversas");
      const dono = { tipo: "clinica" as const, id };
      const ultimos = await listarContatos(banco, dono, 30, { so: "contatos" });
      texto = (await exportarConversas(banco, dono, c.nome, ultimos.map((x) => x.id), "txt")).conteudo + "\n\n" + texto;
    }
    const r = await analisarComportamento(banco, id, texto);
    await registrarAuditoria(banco, { adminId: admin.id, acao: "ia.comportamento.analisar", alvo: id, depois: { caracteres: texto.length, escolhas: r.escolhas.map((e) => `${e.nicho}: ${e.subs.join(", ")}`) }, sucesso: true });
    return Response.json(r);
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não deu para analisar." }, { status: 400 });
  }
}
