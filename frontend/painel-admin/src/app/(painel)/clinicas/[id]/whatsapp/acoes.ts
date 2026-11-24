"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirAdmin, exigirEscrita } from "@/lib/auth/sessao";
import { encerrarPareamento, estadoPareamento, iniciarPareamento, type EstadoPareamento, type Modo } from "@/lib/whatsapp-qr";
import { evolution } from "@/lib/integracoes/evolution";
import {
  conectarWhatsapp,
  desconectarWhatsapp,
  type FimDesconectar,
  vincularInstancia,
} from "@/lib/whatsapp";

const atualizar = (id: string) => revalidatePath(`/clinicas/${id}`, "layout");

export async function acaoConectar(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Instância criada. Escaneie o QR Code.", async () =>
    conectarWhatsapp(await db(), await evolution(), admin.id, id),
  );
  atualizar(id);
  return r;
}

export async function acaoVincular(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const nome = String(form.get("instancia") ?? "");
  const r = await tentar("Conexão ligada a este cliente.", async () => {
    const evo = await evolution();
    await vincularInstancia(await db(), evo, admin.id, id, nome);
    // já puxa a foto e o número, se estiver conectado
    const { atualizarPerfilWhatsapp } = await import("@/lib/whatsapp");
    await atualizarPerfilWhatsapp(await db(), evo, id).catch(() => undefined);
  });
  atualizar(id);
  return r;
}

const MENSAGEM_DESCONECTAR: Record<FimDesconectar, string> = {
  desconectado: "WhatsApp desconectado e aparelho tirado do celular. Confira: “Evolution API” deve sumir de Dispositivos conectados.",
  conexao_apagada:
    "WhatsApp desconectado. A Evolution tinha travado, então apagamos a conexão dela por completo: o aparelho sai do celular. Para conectar de novo, clique em “Conectar WhatsApp”.",
  so_no_painel:
    "WhatsApp desconectado do painel. A Evolution deu erro e não confirmou a saída do celular: se “Evolution API” ainda aparecer em Dispositivos conectados, toque nele e em Desconectar.",
  sem_conexao: "Este cliente já estava sem WhatsApp.",
};

export async function acaoDesconectar(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let fim = "";
  const r = await tentar("", async () => {
    fim = await desconectarWhatsapp(await db(), await evolution(), admin.id, id);
  });
  if (r?.ok !== undefined) r.ok = MENSAGEM_DESCONECTAR[fim as FimDesconectar] ?? MENSAGEM_DESCONECTAR.desconectado;
  atualizar(id);
  return r;
}

/** Reconectar: desconecta o número e já abre o QR Code novo (para todos que estão na tela). */
export async function acaoReconectar(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Desconectado. QR Code novo aberto: escaneie com o celular da empresa.", async () => {
    const banco = await db();
    const evo = await evolution();
    await desconectarWhatsapp(banco, evo, admin.id, id);
    // se a Evolution travou e a conexão foi apagada, cria uma nova (se já existe, não faz nada)
    await conectarWhatsapp(banco, evo, admin.id, id);
    const e = await iniciarPareamento(banco, evo, id, "qr", primeiroNome(admin.nome));
    if (e.erro) throw new Error(e.erro);
  });
  atualizar(id);
  return r;
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] || "Alguém";

// ── Pareamento (QR Code / código): um só por cliente, todos veem o mesmo ──
export type { EstadoPareamento } from "@/lib/whatsapp-qr";

/** Gera o QR Code ou o código (se alguém já gerou, devolve o mesmo). */
export async function acaoIniciarPareamento(id: string, modo: Modo): Promise<EstadoPareamento> {
  const admin = await exigirEscrita();
  try {
    return await iniciarPareamento(await db(), await evolution(), id, modo, primeiroNome(admin.nome));
  } catch (e) {
    return { status: "erro", ativo: false, temNumero: false, erro: e instanceof Error ? e.message : "Erro desconhecido." };
  }
}

/** Estado atual (a tela pergunta a cada 2 s). Liberado também para "só leitura": só olha. */
export async function acaoEstadoPareamento(id: string): Promise<EstadoPareamento> {
  await exigirAdmin();
  const banco = await db();
  const evo = await evolution().catch(() => null);
  try {
    return await estadoPareamento(banco, evo, id);
  } catch (e) {
    return { status: "erro", ativo: false, temNumero: false, erro: e instanceof Error ? e.message : "Erro desconhecido." };
  }
}

/** Cancelar: fecha o QR/código para todos. */
export async function acaoCancelarPareamento(id: string): Promise<void> {
  await exigirEscrita();
  encerrarPareamento(id);
}

/** Troca o número que a clínica deve conectar (a Evolution confere de novo). */
export async function acaoTrocarNumero(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { trocarNumero } = await import("@/lib/numero-clinica");
  // salvou mas não deu para conferir (WhatsApp do Controle desconectado) NÃO é erro: avisa em verde
  let aviso = "Número salvo e conferido no WhatsApp.";
  const r = await tentar("", async () => {
    const evo = await evolution().catch(() => null);
    const c = await trocarNumero(await db(), evo, admin.id, id, String(form.get("numero") ?? ""));
    if (c.estado === "nao_conferido") aviso = `Número salvo. Só não deu para conferir se ele tem WhatsApp agora: ${c.detalhe.replace(/^não deu para conferir /, "")}.`;
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r?.erro ? r : { ok: aviso };
}
