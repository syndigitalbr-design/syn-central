import { db } from "@/db";
import { dataParaDia } from "@/lib/agenda-datas";
import { periodoCliente } from "@/lib/cliente/dados";
import { planilhaRelatorio } from "@/lib/cliente/recursos";
import { clienteAtual } from "@/lib/cliente/sessao";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { temAcesso } from "@/lib/cliente/planos";

/** Baixar planilha (CSV) do relatório do período escolhido. Só da clínica de quem está logado. */
export async function GET(req: Request) {
  const c = await clienteAtual();
  if (!c) return new Response("Entre de novo no painel.", { status: 401 });
  // a planilha faz parte do relatório completo (plano PRO ou ELITE)
  if (!temAcesso((await configuracaoCliente(await db(), c.clinicaId))?.plano, "relatorioCompleto"))
    return new Response("A planilha do relatório está disponível a partir do plano SYN PRO.", { status: 403 });
  const u = new URL(req.url);
  const p = periodoCliente(u.searchParams.get("periodo") || "30dias", dataParaDia(new Date()), u.searchParams.get("de") ?? undefined, u.searchParams.get("ate") ?? undefined);
  const csv = await planilhaRelatorio(await db(), c.clinicaId, p);
  const nome = `relatorio-${c.clinicaNome.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase()}-${p.de}-a-${p.ate}.csv`;
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nome}"`, "Cache-Control": "no-store" },
  });
}
