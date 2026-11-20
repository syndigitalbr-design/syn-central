"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirAdmin, exigirEscrita } from "@/lib/auth/sessao";
import { conferirConexao, pedirQr, type EstadoQr } from "@/lib/whatsapp-qr";
import { evolution } from "@/lib/integracoes/evolution";
import {
  conectarWhatsapp,
  desconectarWhatsapp,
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

export async function acaoDesconectar(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("WhatsApp desconectado.", async () =>
    desconectarWhatsapp(await db(), await evolution(), admin.id, id),
  );
  atualizar(id);
  return r;
}

/** Reconectar: desconecta o número e já abre o QR Code novo para escanear. */
export async function acaoReconectar(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Desconectado. Gerando o QR Code novo…", async () =>
    desconectarWhatsapp(await db(), await evolution(), admin.id, id),
  );
  atualizar(id);
  if (r?.erro) return r;
  redirect(`/clinicas/${id}/whatsapp?qr=1`);
}

export type { EstadoQr } from "@/lib/whatsapp-qr";

/** Pede à Evolution o QR Code (o admin chama; a lógica fica em lib/whatsapp-qr.ts). */
export async function gerarQr(id: string): Promise<EstadoQr> {
  await exigirEscrita();
  try {
    return await pedirQr(await db(), await evolution(), id);
  } catch (e) {
    return { status: "erro", erro: e instanceof Error ? e.message : "Erro desconhecido." };
  }
}

/** Só confere se o celular já escaneou (também liberado para "só leitura"). */
export async function conferirWhatsapp(id: string): Promise<EstadoQr> {
  await exigirAdmin();
  try {
    return await conferirConexao(await db(), await evolution(), id);
  } catch (e) {
    return { status: "erro", erro: e instanceof Error ? e.message : "Erro desconhecido." };
  }
}

/** Troca o número que a clínica deve conectar (a Evolution confere de novo). */
export async function acaoTrocarNumero(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { trocarNumero } = await import("@/lib/numero-clinica");
  const r = await tentar("Número salvo.", async () => {
    const evo = await evolution().catch(() => null);
    const c = await trocarNumero(await db(), evo, admin.id, id, String(form.get("numero") ?? ""));
    if (c.estado === "nao_conferido") throw new Error(`Número salvo, mas ${c.detalhe}.`);
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}
