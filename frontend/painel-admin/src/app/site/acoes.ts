"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { db } from "@/db";
import { ipDe } from "@/lib/seguranca/limite-login";
import { dentroDoLimite, esquemaLeadSite, registrarLeadSite } from "@/lib/site/lead";

export type EstadoContatoSite = { ok: true; nome: string } | { ok: false; erro: string } | null;

/** Formulário "Fale com o time" do site: vira lead na Operação do admin (lib/site/lead.ts). */
export async function enviarContatoSite(_: EstadoContatoSite, form: FormData): Promise<EstadoContatoSite> {
  const nomeDigitado = String(form.get("nome") ?? "").trim().split(/\s+/)[0] || "";
  // armadilha para robôs: campo escondido que gente de verdade não preenche, e envio rápido demais
  const abertoEm = Number(form.get("aberto_em") ?? 0);
  if (String(form.get("empresa_site") ?? "") || (abertoEm && Date.now() - abertoEm < 2500)) {
    return { ok: true, nome: nomeDigitado };
  }
  const r = esquemaLeadSite.safeParse({
    nome: form.get("nome") ?? "",
    negocio: form.get("negocio") ?? "",
    whatsapp: form.get("whatsapp") ?? "",
    interesse: form.get("interesse") ?? "teste",
    plano: form.get("plano") ?? undefined,
  });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message ?? "Confira os dados." };
  if (!dentroDoLimite(ipDe(await headers()))) {
    return { ok: false, erro: "Recebemos muitos pedidos daqui agora. Tente de novo mais tarde ou chame a gente no WhatsApp." };
  }
  try {
    const banco = await db();
    await registrarLeadSite(banco, r.data);
    // aviso no grupo "Leads do site" logo depois da resposta (o visitante não espera o WhatsApp)
    after(async () => {
      try {
        const [{ avisarLeadsDoSiteAgora }, { depsAvisos }] = await Promise.all([import("@/lib/avisos-grupo"), import("@/lib/avisos-grupo-deps")]);
        await avisarLeadsDoSiteAgora(banco, await depsAvisos(banco));
      } catch (e) {
        console.error("[site] aviso no grupo de leads", e instanceof Error ? e.message : e);
      }
    });
  } catch (e) {
    console.error("[site] erro ao gravar pedido de contato", e);
    return { ok: false, erro: "Não conseguimos enviar agora. Tente de novo em instantes ou chame a gente no WhatsApp." };
  }
  return { ok: true, nome: r.data.nome.split(" ")[0] };
}
