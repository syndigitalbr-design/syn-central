"use server";

import { marcarChamadoVisto } from "@/lib/ao-vivo";
import { exigirAdmin } from "@/lib/auth/sessao";

/** Quem foi chamado para a reunião clicou em "Entrar" ou "Agora não": não mostra de novo. */
export async function acaoChamadoVisto(id: string): Promise<void> {
  const eu = await exigirAdmin();
  marcarChamadoVisto(id, eu.id);
}
