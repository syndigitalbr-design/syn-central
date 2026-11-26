"use server";

import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { evolution } from "@/lib/integracoes/evolution";
import { encerrarPareamento, estadoPareamento, iniciarPareamento, type EstadoPareamento, type Modo } from "@/lib/whatsapp-qr";

/**
 * O cliente reconecta o PRÓPRIO WhatsApp (QR Code ou código). A clínica vem SEMPRE da sessão do
 * cliente, nunca da tela. Mesma lógica do admin (lib/whatsapp-qr.ts).
 */
export async function acaoIniciarPareamentoCliente(modo: Modo): Promise<EstadoPareamento> {
  const c = await exigirCliente();
  try {
    return await iniciarPareamento(await db(), await evolution(), c.clinicaId, modo, c.nome.split(/\s+/)[0]);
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
