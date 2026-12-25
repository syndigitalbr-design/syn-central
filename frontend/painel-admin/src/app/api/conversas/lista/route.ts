import { db } from "@/db";
import { areaDoCaminho } from "@/lib/auth/areas";
import { adminAtual } from "@/lib/auth/sessao";
import { blocoDeConversas } from "@/lib/conversas-lista";

/** Um bloco da lista de Conversas do admin (23/12/2026): a tela pede só o que está à vista. */
export async function GET(req: Request) {
  const admin = await adminAtual();
  if (!admin) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const tipo = q.get("tipo");
  const id = q.get("id") ?? "";
  const bloco = Number(q.get("bloco") ?? 0);
  if ((tipo !== "clinica" && tipo !== "recurso") || !/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(bloco) || bloco < 0 || bloco > 10_000)
    return Response.json({ erro: "Pedido inválido." }, { status: 400 });
  const area = areaDoCaminho(tipo === "clinica" ? "/clinicas" : "/controle");
  if (area && admin.areasBloqueadas.includes(area)) return Response.json({ erro: "Você não tem acesso a esta área." }, { status: 403 });
  const so = q.get("so");
  const r = await blocoDeConversas(await db(), { tipo, id }, { so: so === "contatos" || so === "grupos" ? so : undefined, bloco, busca: (q.get("busca") ?? "").slice(0, 80) });
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}
