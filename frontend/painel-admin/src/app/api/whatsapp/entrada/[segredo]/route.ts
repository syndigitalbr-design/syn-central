import { db } from "@/db";
import { criarResumir } from "@/lib/resumo-humano";
import { conferirSegredo, receberEvento } from "@/lib/whatsapp-entrada";
import { anotarWebhook } from "@/lib/ia-atendente-loop";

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
    const enviar = async (instancia: string, para: string, texto: string) => {
      const { evolution } = await import("@/lib/integracoes/evolution");
      return (await evolution()).enviarTexto(instancia, para, texto, 0);
    };
    const feito = await receberEvento(banco, corpo, enviar, criarResumir(banco));
    anotarWebhook(`${String((corpo as { event?: string })?.event ?? "?")}: ${feito}`);
    return Response.json({ ok: true, feito });
  } catch (e) {
    console.error("[whatsapp entrada]", e instanceof Error ? e.message : e);
    anotarWebhook(`erro: ${e instanceof Error ? e.message : String(e)}`);
    return Response.json({ ok: false }, { status: 500 });
  }
}
