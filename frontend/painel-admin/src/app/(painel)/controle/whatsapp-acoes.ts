"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirAdmin, exigirEscrita } from "@/lib/auth/sessao";
import { avisoDeTeste, montarN8nDoGrupo, salvarConfigAvisos } from "@/lib/avisos-grupo";
import { depsAvisos } from "@/lib/avisos-grupo-deps";
import { n8n } from "@/lib/integracoes/n8n";
import {
  criarGrupoWhatsapp,
  desligarGrupo,
  editarGrupo,
  estadoNumeroSyn,
  ligarGrupoExistente,
  origensDeGrupo,
  qrNumeroSyn,
  codigoNumeroSyn,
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

/** Trocar/conectar o número da SYN digitando o número: devolve o código de 8 letras (10/12/2026). */
export async function acaoCodigoNumero(numero: string): Promise<{ codigo?: string; erro?: string }> {
  const admin = await exigirEscrita();
  try {
    const codigo = await codigoNumeroSyn(await db(), await evolution(), admin.id, numero);
    revalidatePath("/controle", "layout");
    return { codigo };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para gerar o código." };
  }
}

// ── Grupos ──
/**
 * Grupo de avisos: cria a pasta e o fluxo dele no n8n. Se o n8n falhar, o grupo funciona do mesmo
 * jeito (o painel manda direto) e dá para tentar de novo na tela.
 */
async function montarFluxo(adminId: string, id: string): Promise<string> {
  try {
    await montarN8nDoGrupo(await db(), await n8n(), adminId, id);
    return " A pasta e o fluxo no n8n também ficaram prontos.";
  } catch (e) {
    return ` O grupo já funciona, mas o fluxo no n8n não foi criado (${e instanceof Error ? e.message : "erro"}). Tente de novo em “Montar no n8n”.`;
  }
}

export async function acaoMontarN8n(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Pasta e fluxo prontos no n8n.", async () => montarN8nDoGrupo(await db(), await n8n(), admin.id, id));
  revalidatePath("/controle", "layout");
  return r;
}

export async function acaoConfigAvisos(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Avisos salvos.", async () =>
    salvarConfigAvisos(await db(), admin.id, id, {
      tipos: f.getAll("tipo").map(String),
      minutosEspera: Number(f.get("minutosEspera")),
      horaResumo: Number(f.get("horaResumo")),
      mostrarMensagem: f.get("mostrarMensagem") === "on",
      pausarIa: f.get("pausarIa") === "on",
      marcar: String(f.get("marcar") ?? ""),
    }),
  );
  revalidatePath("/controle", "layout");
  return r;
}

export async function acaoTestarAvisos(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  await exigirEscrita();
  let ok = "";
  const r = await tentar("", async () => {
    const banco = await db();
    const t = await avisoDeTeste(banco, await depsAvisos(banco), id);
    ok = t.silenciado ? "O fluxo do n8n escolheu não mandar este aviso." : `Aviso de teste enviado no grupo${t.via === "n8n" ? ", passando pelo n8n" : ""}.${t.detalhe ? ` ${t.detalhe}` : ""}`;
  });
  if (r?.ok !== undefined) r.ok = ok;
  revalidatePath("/controle", "layout");
  return r;
}

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function acaoCriarGrupo(_: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let id = "";
  const funcao = texto(f, "funcao");
  const r = await tentar("Grupo criado no WhatsApp e ligado ao painel.", async () => {
    id = await criarGrupoWhatsapp(await db(), await evolution(), admin.id, {
      nome: texto(f, "nome"),
      origem: texto(f, "origem"),
      funcao,
      clinicaId: texto(f, "clinicaId") || undefined,
      participantes: texto(f, "participantes"),
    });
  });
  if (r?.ok && funcao === "avisos") r.ok += await montarFluxo(admin.id, id);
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
  let id = "";
  const r = await tentar("Grupo ligado ao painel.", async () => {
    id = await ligarGrupoExistente(await db(), admin.id, dados);
  });
  if (r?.ok && dados.funcao === "avisos") r.ok += await montarFluxo(admin.id, id);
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
