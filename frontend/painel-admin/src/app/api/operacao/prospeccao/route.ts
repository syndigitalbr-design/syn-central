import { db } from "@/db";
import { areaDoCaminho } from "@/lib/auth/areas";
import { adminAtual } from "@/lib/auth/sessao";
import { contarProspeccao, ehAba, ehDono, listarProspeccao, mandadasHoje } from "@/lib/crm-prospeccao";

/** A lista da Prospecção (24/12/2026): só a página pedida e os números das abas. */
export async function GET(req: Request) {
  const admin = await adminAtual();
  if (!admin) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  const area = areaDoCaminho("/operacao");
  if (area && admin.areasBloqueadas.includes(area)) return Response.json({ erro: "Você não tem acesso a esta área." }, { status: 403 });
  const q = new URL(req.url).searchParams;
  const aba = q.get("aba");
  const dono = q.get("de");
  const pular = Number(q.get("pular") ?? 0);
  const quantos = Number(q.get("quantos") ?? 30);
  if (!ehAba(aba) || !ehDono(dono) || !Number.isInteger(pular) || pular < 0 || !Number.isInteger(quantos) || quantos < 1 || quantos > 300)
    return Response.json({ erro: "Pedido inválido." }, { status: 400 });
  const banco = await db();
  const f = { dono, euId: admin.id, canal: q.get("canal") ?? "", busca: q.get("busca") ?? "" };
  const [lista, contagem, hoje] = await Promise.all([listarProspeccao(banco, aba, f, pular, quantos), contarProspeccao(banco, f), mandadasHoje(banco, admin.id)]);
  return Response.json({ ...lista, contagem, hoje }, { headers: { "Cache-Control": "no-store" } });
}
