import { db } from "@/db";
import { blocoDoCliente, lerFiltro } from "@/lib/cliente/conversas-lista";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { travadoSemWhatsapp } from "@/lib/cliente/recursos";
import { clienteAtual } from "@/lib/cliente/sessao";

/** Um bloco da lista de Conversas do cliente (28/12/2026): sempre a empresa da sessão. */
export async function GET(req: Request) {
  const c = await clienteAtual();
  if (!c) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const bloco = Number(q.get("bloco") ?? 0);
  if (!Number.isInteger(bloco) || bloco < 0 || bloco > 10_000) return Response.json({ erro: "Pedido inválido." }, { status: 400 });
  const banco = await db();
  if (travadoSemWhatsapp(await configuracaoCliente(banco, c.clinicaId), c.admin)) return Response.json({ erro: "Conecte o WhatsApp primeiro." }, { status: 403 });
  const r = await blocoDoCliente(banco, c.clinicaId, { filtro: lerFiltro(q.get("filtro")), bloco, busca: (q.get("busca") ?? "").slice(0, 80) });
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}
