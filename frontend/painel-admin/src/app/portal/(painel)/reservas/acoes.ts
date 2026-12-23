"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { exigirCliente } from "@/lib/cliente/sessao";
import { telaAlterar, telaBistro, telaCancelar, telaConfig, telaCriar, telaFecharDia, telaLimiteDoDia, telaLimites, telaPresenca, type QuemMexe } from "@/lib/reservas-tela";

/**
 * Reservas no painel do cliente (18/12/2026). Sempre a empresa de quem está logado: o navegador só manda
 * o id da reserva, e ela só é achada dentro desta empresa. Ligar/desligar as reservas é só da SYN.
 */
async function quem(): Promise<QuemMexe> {
  const c = await exigirCliente();
  return { clinicaId: c.clinicaId, adminId: null, origem: "cliente", podeLigar: false };
}
const pronto = (r: Resultado) => {
  revalidatePath("/portal/reservas");
  return r;
};

export async function acaoReservaCriar(_: Resultado, f: FormData) {
  return pronto(await telaCriar(await quem(), f));
}
export async function acaoReservaAlterar(reservaId: string, _: Resultado, f: FormData) {
  return pronto(await telaAlterar(await quem(), reservaId, f));
}
export async function acaoReservaCancelar(reservaId: string, _: Resultado, f: FormData) {
  return pronto(await telaCancelar(await quem(), reservaId, f));
}
export async function acaoReservaPresenca(reservaId: string, status: "chegou" | "nao_veio" | "confirmada", _: Resultado) {
  return pronto(await telaPresenca(await quem(), reservaId, status));
}
export async function acaoReservaFecharDia(dia: string, fechar: boolean, _: Resultado) {
  return pronto(await telaFecharDia(await quem(), dia, fechar));
}
export async function acaoReservaBistro(_: Resultado, f: FormData) {
  return pronto(await telaBistro(await quem(), f));
}
export async function acaoReservaLimites(_: Resultado, f: FormData) {
  return pronto(await telaLimites(await quem(), f));
}
export async function acaoReservaLimiteDoDia(dia: string, _: Resultado, f: FormData) {
  return pronto(await telaLimiteDoDia(await quem(), dia, f));
}
export async function acaoReservaConfig(_: Resultado, f: FormData) {
  return pronto(await telaConfig(await quem(), f));
}
