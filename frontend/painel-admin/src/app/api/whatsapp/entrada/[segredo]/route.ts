import { db } from "@/db";
import { conferirSegredo, receberEvento } from "@/lib/whatsapp-entrada";

/**
 * A Evolution manda aqui cada mensagem do WhatsApp (rede interna do servidor). Sem login: quem
 * protege é o segredo no endereço. Responde rápido sempre; o atendente de IA responde depois.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/whatsapp/entrada/[segredo]">) {
  const { segredo } = await ctx.params;
  const banco = await db();
  if (!(await conferirSegredo(banco, segredo))) return new Response("não", { status: 404 });
  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return Response.json({ ok: false, motivo: "corpo inválido" }, { status: 400 });
  }
  try {
    return Response.json({ ok: true, feito: await receberEvento(banco, corpo) });
  } catch (e) {
    console.error("[whatsapp entrada]", e instanceof Error ? e.message : e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
