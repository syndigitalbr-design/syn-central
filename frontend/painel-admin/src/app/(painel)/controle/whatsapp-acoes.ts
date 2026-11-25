"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirAdmin, exigirEscrita } from "@/lib/auth/sessao";
import {
  criarGrupoWhatsapp,
  desligarGrupo,
  editarGrupo,
  estadoNumeroSyn,
  ligarGrupoExistente,
  origensDeGrupo,
  qrNumeroSyn,
  type EstadoNumeroSyn,
} from "@/lib/controle-whatsapp";
import { evolution } from "@/lib/integracoes/evolution";

const evoOuNulo = () => evolution().catch(() => null);

// ── Número da SYN ──
export async function acaoEstadoNumero(): Promise<EstadoNumeroSyn> {
  await exigirAdmin();
  return estadoNumeroSyn(await db(), await evoOuNulo());
}

export async function acaoQrNumero(trocar: boolean): Promise<{ qr?: string; conectado?: boolean; erro?: string }> {
  const admin = await exigirEscrita();
  try {
    const qr = await qrNumeroSyn(await db(), await evolution(), admin.id, trocar);
    revalidatePath("/controle", "layout");
    return qr ? { qr } : { conectado: true };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para gerar o QR Code." };
  }
}

// ── Grupos ──
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function acaoCriarGrupo(_: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Grupo criado no WhatsApp e ligado ao painel.", async () =>
    criarGrupoWhatsapp(await db(), await evolution(), admin.id, {
      nome: texto(f, "nome"),
      origem: texto(f, "origem"),
      funcao: texto(f, "funcao"),
      clinicaId: texto(f, "clinicaId") || undefined,
      participantes: texto(f, "participantes"),
    }),
  );
  revalidatePath("/controle", "layout");
  return r;
}

export async function acaoListarGruposDoNumero(origem: string): Promise<{ grupos?: { id: string; nome: string; membros: number | null }[]; erro?: string }> {
  await exigirAdmin();
  try {
    const o = (await origensDeGrupo(await db())).find((x) => x.valor === origem);
    if (!o) return { erro: "Escolha um número conectado." };
    return { grupos: await (await evolution()).listarGrupos(o.instancia) };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para listar os grupos." };
  }
}

export async function acaoLigarGrupo(dados: { origem: string; jid: string; nome: string; funcao: string; clinicaId?: string }): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Grupo ligado ao painel.", async () => ligarGrupoExistente(await db(), admin.id, dados));
  revalidatePath("/controle", "layout");
  return r;
}

export async function acaoEditarGrupo(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Grupo salvo.", async () =>
    editarGrupo(await db(), admin.id, id, { funcao: texto(f, "funcao"), clinicaId: texto(f, "clinicaId") || undefined }),
  );
  revalidatePath("/controle", "layout");
  return r;
}

export async function acaoDesligarGrupo(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Grupo tirado do painel (ele continua existindo no WhatsApp).", async () => desligarGrupo(await db(), admin.id, id));
  revalidatePath("/controle", "layout");
  return r;
}
