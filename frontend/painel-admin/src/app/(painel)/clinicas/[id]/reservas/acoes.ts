"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { exigirEscrita } from "@/lib/auth/sessao";
import { telaAlterar, telaCancelar, telaConfig, telaCriar, telaFecharDia, telaPresenca, type QuemMexe } from "@/lib/reservas-tela";

/** Reservas no admin (18/12/2026): a SYN pode tudo, inclusive ligar e desligar. */
async function quem(clinicaId: string): Promise<QuemMexe> {
  const a = await exigirEscrita();
  return { clinicaId, adminId: a.id, origem: "painel", podeLigar: true };
}
const pronto = (id: string, r: Resultado) => {
  revalidatePath(`/clinicas/${id}/reservas`);
  return r;
};

export async function acaoReservaCriar(id: string, _: Resultado, f: FormData) {
  return pronto(id, await telaCriar(await quem(id), f));
}
export async function acaoReservaAlterar(id: string, reservaId: string, _: Resultado, f: FormData) {
  return pronto(id, await telaAlterar(await quem(id), reservaId, f));
}
export async function acaoReservaCancelar(id: string, reservaId: string, _: Resultado, f: FormData) {
  return pronto(id, await telaCancelar(await quem(id), reservaId, f));
}
export async function acaoReservaPresenca(id: string, reservaId: string, status: "chegou" | "nao_veio" | "confirmada", _: Resultado) {
  return pronto(id, await telaPresenca(await quem(id), reservaId, status));
}
export async function acaoReservaFecharDia(id: string, dia: string, fechar: boolean, _: Resultado) {
  return pronto(id, await telaFecharDia(await quem(id), dia, fechar));
}
export async function acaoReservaConfig(id: string, _: Resultado, f: FormData) {
  return pronto(id, await telaConfig(await quem(id), f));
}
