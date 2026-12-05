"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { exigirEscrita } from "@/lib/auth/sessao";
import { atualizarClinica, criarClinica } from "@/lib/clinicas";
import { conferirEdicao, EdicaoSimultanea } from "@/lib/edicao";
import { apagarDeVez, emSegundoPlano, mandarParaLixeira, montarClinica, tirarDaLixeira } from "@/lib/orquestracao";
import { ETAPAS_CLINICA, prepararEtapas, ultimaMontagem } from "@/lib/provisao";

const primeiroErro = (e: z.ZodError) => e.issues[0]?.message ?? "Dados inválidos";

export async function novaClinica(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const banco = await db();
  let id: string;
  let nota: string;
  try {
    // o número precisa ter WhatsApp (a Evolution confere) e não pode ser de outra clínica
    const { validarNumero } = await import("@/lib/numero-clinica");
    const { evolution } = await import("@/lib/integracoes/evolution");
    const evo = await evolution().catch(() => null);
    const { numero, conferencia } = await validarNumero(banco, evo, String(form.get("numeroWhatsapp") ?? ""));
    nota = `WhatsApp +${numero}: ${conferencia.detalhe}.`;
    // o login do painel do cliente nasce junto (05/12/2026): confere antes, cria logo depois
    const { conferirNovoLogin, criarAcessoCliente } = await import("@/lib/cliente/auth");
    const login = { email: String(form.get("loginEmail") ?? ""), senha: String(form.get("loginSenha") ?? "") };
    await conferirNovoLogin(banco, login);
    const dados = Object.fromEntries([...form].filter(([k]) => k !== "loginEmail" && k !== "loginSenha"));
    id = await criarClinica(banco, admin.id, dados as never, { numeroEsperado: numero });
    const nomeLogin = String(form.get("responsavel") ?? "").trim() || String(form.get("nome") ?? "").trim() || "Cliente";
    await criarAcessoCliente(banco, admin.id, id, { nome: nomeLogin, ...login }).catch((e: unknown) => {
      nota += ` Login do cliente não criado (${e instanceof Error ? e.message : "erro"}): crie na aba Acesso.`;
    });
  } catch (e) {
    if (e instanceof z.ZodError) return { erro: primeiroErro(e) };
    if (e instanceof Error && !("digest" in e)) return { erro: e.message };
    throw e;
  }
  // já monta lá fora (Evolution + n8n); a tela da clínica mostra cada etapa ao vivo
  await prepararEtapas(banco, { tipo: "clinica", id }, "criar", ETAPAS_CLINICA.criar);
  emSegundoPlano(() => montarClinica(banco, admin.id, id, "criar", { nota }));
  revalidatePath("/clinicas");
  redirect(`/clinicas/${id}`);
}

export async function salvarDadosClinica(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const banco = await db();
  try {
    await conferirEdicao(banco, admin.id, id, ["clinica.atualizar"], form);
    await atualizarClinica(banco, admin.id, id, Object.fromEntries(form) as never);
  } catch (e) {
    if (e instanceof z.ZodError) return { erro: primeiroErro(e) };
    if (e instanceof EdicaoSimultanea) return { erro: e.message };
    throw e;
  }
  // clínica já montada pelo painel: confere lá fora e renomeia pasta e fluxo se o nome mudou
  if (await ultimaMontagem(banco, { tipo: "clinica", id })) {
    emSegundoPlano(() => montarClinica(banco, admin.id, id, "sincronizar", { recomecar: true }));
  }
  revalidatePath(`/clinicas/${id}`, "layout");
  return { ok: "Dados salvos." };
}

/** Excluir: vai para a lixeira na hora e desmonta lá fora (Evolution e n8n) em segundo plano. */
export async function excluirClinicaAcao(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const banco = await db();
  try {
    await mandarParaLixeira(banco, admin.id, id, String(form.get("confirmacao") ?? ""));
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para excluir." };
  }
  emSegundoPlano(() => montarClinica(banco, admin.id, id, "excluir", { recomecar: true }));
  revalidatePath("/", "layout");
  redirect("/controle/lixeira");
}

/** "Tentar de novo": continua a última operação (criar / sincronizar / excluir) da etapa que falhou. */
export async function tentarDeNovoAcao(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const banco = await db();
  const ultima = await ultimaMontagem(banco, { tipo: "clinica", id });
  if (!ultima) return { erro: "Nada para tentar de novo." };
  emSegundoPlano(() => montarClinica(banco, admin.id, id, ultima.operacao));
  return { ok: "Tentando de novo. Acompanhe as etapas aqui." };
}

/** Clínica que ainda não foi montada pelo painel (antiga ou vinda da Operação): monta agora. */
export async function montarAgoraAcao(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const banco = await db();
  emSegundoPlano(() => montarClinica(banco, admin.id, id, "criar"));
  revalidatePath(`/clinicas/${id}`);
  return { ok: "Montando. Acompanhe as etapas aqui." };
}

export async function restaurarClinicaAcao(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const banco = await db();
  try {
    await tirarDaLixeira(banco, admin.id, id);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para restaurar." };
  }
  emSegundoPlano(() => montarClinica(banco, admin.id, id, "criar", { recomecar: true, restaurada: true }));
  revalidatePath("/", "layout");
  redirect(`/clinicas/${id}`);
}

export async function apagarDeVezAcao(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  try {
    await apagarDeVez(await db(), admin.id, id);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para apagar." };
  }
  revalidatePath("/", "layout");
  return { ok: "Apagada de vez." };
}

export async function criarFichaCrm(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { criarFichaDaClinica } = await import("@/lib/crm");
  const fichaId = await criarFichaDaClinica(await db(), admin.id, id);
  revalidatePath("/", "layout");
  redirect(`/operacao/${fichaId}`);
}

/** Emergência: desliga a IA de todos. Só depois de digitar as 4 letras mostradas na tela. */
export async function acaoDesligarTodasIas(codigo: string, digitado: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  if (!/^[A-Z]{4}$/.test(codigo) || digitado.trim().toUpperCase() !== codigo) return { erro: "As letras não conferem. Nada foi desligado." };
  const { desligarTodasIas } = await import("@/lib/ia");
  const { tentar } = await import("@/lib/acao");
  let n = { clientes: 0, recursos: 0 };
  const r = await tentar("", async () => {
    n = await desligarTodasIas(await db(), admin.id);
  });
  revalidatePath("/", "layout");
  if (r?.erro) return r;
  return { ok: `Pronto: IA desligada em ${n.clientes} ${n.clientes === 1 ? "cliente" : "clientes"}${n.recursos ? ` e ${n.recursos} do Controle` : ""}. As mensagens continuam sendo gravadas.` };
}

/** Ordem arrastada na lista de Clientes. */
export async function acaoSalvarOrdem(ids: string[]): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarOrdemClinicas } = await import("@/lib/clinicas");
  const { tentar } = await import("@/lib/acao");
  const r = await tentar("Ordem salva.", async () => salvarOrdemClinicas(await db(), admin.id, ids));
  revalidatePath("/clinicas");
  return r;
}

/** Religa SÓ as IAs que o botão de emergência desligou. Mesma confirmação de 4 letras. */
export async function acaoReligarDesligadas(codigo: string, digitado: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  if (!/^[A-Z]{4}$/.test(codigo) || digitado.trim().toUpperCase() !== codigo) return { erro: "As letras não conferem. Nada foi ligado." };
  const { religarDesligadas } = await import("@/lib/ia");
  const { tentar } = await import("@/lib/acao");
  let n = { clientes: 0, recursos: 0 };
  const r = await tentar("", async () => {
    n = await religarDesligadas(await db(), admin.id);
  });
  revalidatePath("/", "layout");
  if (r?.erro) return r;
  return { ok: `Pronto: IA ligada de novo em ${n.clientes} ${n.clientes === 1 ? "cliente" : "clientes"}${n.recursos ? ` e ${n.recursos} do Controle` : ""} (só as que o botão tinha desligado).` };
}
