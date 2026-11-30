import { db } from "@/db";
import { planilhaCrm } from "@/lib/cliente/crm";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { temAcesso } from "@/lib/cliente/planos";
import { exigirCliente } from "@/lib/cliente/sessao";

/** Planilha do CRM (respeita os filtros da tela). Só do plano que tem CRM e só da clínica da sessão. */
export async function GET(req: Request) {
  const c = await exigirCliente();
  const banco = await db();
  const cfg = await configuracaoCliente(banco, c.clinicaId);
  if (!temAcesso(cfg?.plano, "crm")) return new Response("Disponível no plano SYN ELITE.", { status: 403 });
  const q = new URL(req.url).searchParams;
  const situacao = q.get("situacao");
  const csv = await planilhaCrm(banco, c.clinicaId, {
    busca: q.get("busca") ?? "",
    etiqueta: q.get("etiqueta") ?? "",
    responsavel: q.get("responsavel") ?? "",
    situacao: situacao === "atrasadas" || situacao === "paradas" ? situacao : "",
  });
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="crm.csv"', "cache-control": "no-store" } });
}
