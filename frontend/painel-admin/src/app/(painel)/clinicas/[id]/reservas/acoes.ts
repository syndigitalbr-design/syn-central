"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { exigirEscrita } from "@/lib/auth/sessao";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { trocarAgendaPorReservas } from "@/lib/reservas";
import { telaAlterar, telaBistro, telaCancelar, telaConfig, telaCriar, telaFecharDia, telaImportar, telaLimiteDoDia, telaLimites, telaModo, telaPresenca, type ModoReservas, type QuemMexe } from "@/lib/reservas-tela";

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
export async function acaoReservaImportar(id: string, _: Resultado, f: FormData) {
  return pronto(id, await telaImportar(await quem(id), f));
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
export async function acaoReservaModo(id: string, modo: ModoReservas, _: Resultado) {
  return pronto(id, await telaModo(await quem(id), modo));
}

// ── teste na aba Reservas: a conversa com a IA e o grupo simulado ──

/** Mensagem do "cliente": a IA responde em segundo plano, no ritmo do WhatsApp, com o prompt deste cliente. */
export async function acaoTesteMensagem(id: string, texto: string): Promise<void> {
  const a = await exigirEscrita();
  const msg = texto.trim().slice(0, 1000);
  if (!msg) return;
  const c = await import("@/lib/conversa-teste");
  const { avisarTelaMudou } = await import("@/lib/ao-vivo");
  const { chaveTesteReservas } = await import("@/lib/reservas-teste");
  const { promptDoCliente } = await import("@/lib/ia-grupo-dono");
  const { responderTeste } = await import("@/lib/teste-ia");
  const { simular } = await import("@/lib/simulador");
  const banco = await db();
  const prompt = await promptDoCliente(banco, id);
  const chave = chaveTesteReservas(id);
  const nome = a.nome.trim().split(/\s+/)[0];
  c.adicionarFala(chave, { de: "cliente", texto: msg, em: new Date().toISOString(), quem: nome });
  const rodada = c.novaRodada(chave);
  avisarTelaMudou();
  void responderTeste(
    banco,
    id,
    rodada,
    { ...prompt, quem: nome, chave },
    {
      esperar: (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms))),
      agora: () => new Date(),
      avisar: avisarTelaMudou,
      simular: async (b, cid, p) => {
        const r = await simular(b, cid, { ...p, testarReservas: true });
        // o texto do erro é da aba IA; aqui, diz onde fica
        return r.ok ? r : { ...r, erro: r.erro.replace("(abaixo, em", "(na aba IA deste cliente, em") };
      },
    },
  ).catch((e) => {
    console.error("[teste das reservas]", e instanceof Error ? e.message : e);
    c.marcarSituacao(chave, null);
    c.liberar(chave);
    avisarTelaMudou();
  });
}
export async function acaoTesteGrupo(id: string, texto: string): Promise<void> {
  const a = await exigirEscrita();
  const { escreverNoGrupoSimulado } = await import("@/lib/reservas-teste");
  await escreverNoGrupoSimulado(await db(), id, texto, a.nome.trim().split(/\s+/)[0]);
}
/** Grupo ✍️ Anotar reservas simulado (22/12/2026). */
export async function acaoTesteAnotar(id: string, texto: string): Promise<void> {
  const a = await exigirEscrita();
  const { escreverNoAnotarSimulado } = await import("@/lib/reservas-teste");
  await escreverNoAnotarSimulado(await db(), id, texto, a.nome.trim().split(/\s+/)[0]);
}
/** A caixinha "pedir o telefone do cliente" do grupo Anotar reservas. */
export async function acaoAnotarTelefone(id: string, pedir: boolean, _: Resultado): Promise<Resultado> {
  const a = await exigirEscrita();
  const { salvarAnotarPedeTelefone } = await import("@/lib/reservas-grupo-ia");
  const r = await tentar(pedir ? "Pronto: a IA vai pedir o telefone do cliente." : "Pronto: o telefone fica opcional.", async () => salvarAnotarPedeTelefone(await db(), a.id, id, pedir));
  return pronto(id, r);
}
export async function acaoTesteRecomecar(id: string): Promise<void> {
  await exigirEscrita();
  const { recomecarTesteReservas } = await import("@/lib/reservas-teste");
  await recomecarTesteReservas(await db(), id);
}

/** Tira a aba Agenda deste cliente e deixa a Reservas no lugar (ou volta). */
export async function acaoTrocarAgenda(id: string, trocar: boolean, _: Resultado): Promise<Resultado> {
  const a = await exigirEscrita();
  const r = await tentar(trocar ? "Pronto: a Agenda saiu e a Reservas ficou no lugar." : "A Agenda voltou.", async () => trocarAgendaPorReservas(await db(), a.id, id, trocar));
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}
export async function acaoReservaBistro(id: string, _: Resultado, f: FormData) {
  return pronto(id, await telaBistro(await quem(id), f));
}
export async function acaoReservaLimites(id: string, _: Resultado, f: FormData) {
  return pronto(id, await telaLimites(await quem(id), f));
}
export async function acaoReservaLimiteDoDia(id: string, dia: string, _: Resultado, f: FormData) {
  return pronto(id, await telaLimiteDoDia(await quem(id), dia, f));
}
export async function acaoReservaConfig(id: string, _: Resultado, f: FormData) {
  return pronto(id, await telaConfig(await quem(id), f));
}
