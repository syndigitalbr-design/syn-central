"use server";

import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { evolution } from "@/lib/integracoes/evolution";
import { prepararWhatsappCliente } from "@/lib/cliente/recursos";
import { encerrarPareamento, estadoPareamento, iniciarPareamento, type EstadoPareamento, type Modo } from "@/lib/whatsapp-qr";

const COOKIE_PULOU = "syn_pulou_whatsapp";

/**
 * O cliente reconecta o PRÓPRIO WhatsApp (QR Code ou código). A clínica vem SEMPRE da sessão do
 * cliente, nunca da tela. Mesma lógica do admin (lib/whatsapp-qr.ts).
 */
export async function acaoIniciarPareamentoCliente(modo: Modo): Promise<EstadoPareamento> {
  const c = await exigirCliente();
  try {
    const banco = await db();
    const quem = c.nome.split(/\s+/)[0];
    let r = await iniciarPareamento(banco, await evolution(), c.clinicaId, modo, quem);
    if (r.status === "sem_instancia") {
      // primeira vez: monta o WhatsApp deste cliente na Evolution (igual ao admin) e tenta de novo
      const p = await prepararWhatsappCliente(banco, c.clinicaId);
      if (p === "preparando") return { status: "sem_instancia", ativo: false, temNumero: r.temNumero, erro: "Estamos preparando o seu WhatsApp. Tente de novo em alguns segundos." };
      if (typeof p === "object") return { status: "erro", ativo: false, temNumero: r.temNumero, erro: `Não deu para preparar o seu WhatsApp agora (${p.erro}). Tente de novo em alguns minutos ou fale com a SYN.` };
      r = await iniciarPareamento(banco, await evolution(), c.clinicaId, modo, quem);
    }
    return r;
  } catch (e) {
    return { status: "erro", ativo: false, temNumero: false, erro: e instanceof Error ? e.message : "Erro desconhecido." };
  }
}

export async function acaoEstadoPareamentoCliente(): Promise<EstadoPareamento> {
  const c = await exigirCliente();
  const evo = await evolution().catch(() => null);
  try {
    return await estadoPareamento(await db(), evo, c.clinicaId);
  } catch (e) {
    return { status: "erro", ativo: false, temNumero: false, erro: e instanceof Error ? e.message : "Erro desconhecido." };
  }
}

export async function acaoCancelarPareamentoCliente(): Promise<void> {
  const c = await exigirCliente();
  encerrarPareamento(c.clinicaId);
}

/** "Pular por agora": abre o painel sem conectar (o aviso de conectar continua no Início). */
export async function acaoPularWhatsapp(): Promise<void> {
  const c = await exigirCliente();
  const { cookies } = await import("next/headers");
  const { redirect } = await import("next/navigation");
  (await cookies()).set(COOKIE_PULOU, c.clinicaId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 86_400 });
  redirect("/");
}
