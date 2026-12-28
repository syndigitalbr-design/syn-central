import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clinicas } from "@/db/schema";
import { adminAtual } from "@/lib/auth/sessao";
import { mudarCardapio, verCardapio } from "@/lib/cardapio-rota";
import { temExclusiva } from "@/lib/exclusivos";

/** O mesmo cardápio do painel do cliente, cuidado pela SYN (Base de dados → Cardápio, 28/12/2026). */
export async function POST(req: Request, ctx: RouteContext<"/api/clinicas/[id]/cardapio">) {
  const admin = await adminAtual();
  if (!admin) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  if (admin.papel === "leitura") return Response.json({ erro: "Seu acesso é só de leitura." }, { status: 403 });
  const { id } = await ctx.params;
  const banco = await db();
  if (!(await daFerramenta(id))) return Response.json({ erro: "Este cliente não tem a tela Cardápio." }, { status: 403 });
  return mudarCardapio(req, banco, { adminId: admin.id, nome: admin.nome, lado: "admin" }, id);
}

export async function GET(req: Request, ctx: RouteContext<"/api/clinicas/[id]/cardapio">) {
  if (!(await adminAtual())) return new Response("Entre de novo no painel.", { status: 401 });
  const { id } = await ctx.params;
  if (!(await daFerramenta(id))) return new Response("Não encontrado.", { status: 404 });
  return verCardapio(req, await db(), id);
}

async function daFerramenta(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const [c] = await (await db()).select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, id));
  return !!c && temExclusiva(c.nome, "cardapio");
}
