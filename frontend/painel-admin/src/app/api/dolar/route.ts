import { db } from "@/db";
import { cotacaoDolar } from "@/lib/cotacao-dolar";

/** Cotação do dólar para o Início se atualizar sozinho (só para quem está logado: o proxy protege /api). */
export async function GET() {
  const c = await cotacaoDolar(await db());
  return Response.json({ valor: c.valor, variacao: c.variacao, aoVivo: c.aoVivo, em: c.em.toISOString() }, { headers: { "cache-control": "no-store" } });
}
