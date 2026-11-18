import { fecharDb } from "@/db";

/**
 * SÓ PARA O PC DE TESTE: fecha o banco embutido e desliga o painel sem estragar os dados.
 * Não existe no servidor (lá o banco é Postgres de verdade) e só aceita chamadas do próprio PC.
 * Uso: npm run painel:desligar
 */
export async function POST(req: Request) {
  const local = (process.env.DATABASE_URL ?? "").startsWith("pglite://");
  const host = new URL(req.url).hostname;
  if (!local || !["localhost", "127.0.0.1", "::1"].includes(host)) {
    return new Response("Não encontrado", { status: 404 });
  }
  await fecharDb();
  setTimeout(() => process.exit(0), 200);
  return Response.json({ ok: true, mensagem: "Banco fechado. Painel desligando." });
}
