"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { anotarNoCrm, concluirTarefaCrm, criarContatoCrm, criarTarefaCrm, moverNoCrm, salvarEtapas, salvarNoCrm, type TipoEtapa } from "@/lib/cliente/crm";
import { exigirCliente } from "@/lib/cliente/sessao";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { exigirAcesso } from "@/lib/cliente/planos";

/** O CRM é do plano ELITE (28/11/2026): recusa também pelo servidor, não só na tela. */
async function exigirCrm(clinicaId: string) {
  exigirAcesso((await configuracaoCliente(await db(), clinicaId))?.plano, "crm");
}
const texto = (f: FormData, k: string) => String(f.get(k) ?? "");

/** A clínica e o autor vêm SEMPRE da sessão. */
async function fazer(ok: string, acao: (clinicaId: string, autor: string) => Promise<unknown>): Promise<Resultado> {
  const c = await exigirCliente();
  const r = await tentar(ok, async () => {
    await exigirCrm(c.clinicaId);
    await acao(c.clinicaId, c.admin ? "SYN" : c.nome);
  });
  revalidatePath("/portal/crm");
  return r;
}

/** Arrastar o cartão (ou escolher a etapa). Devolve o aviso de erro, se houver. */
export async function acaoMoverCrm(contatoId: string, etapa: string): Promise<string | null> {
  const r = await fazer("", async (id, autor) => moverNoCrm(await db(), id, contatoId, etapa, autor));
  return r?.erro ?? null;
}

export async function acaoConcluirTarefa(tarefaId: string): Promise<string | null> {
  const r = await fazer("", async (id) => concluirTarefaCrm(await db(), id, tarefaId));
  return r?.erro ?? null;
}

export async function acaoSalvarCrm(contatoId: string, _: Resultado, f: FormData): Promise<Resultado> {
  return fazer("Salvo.", async (id, autor) =>
    salvarNoCrm(
      await db(),
      id,
      contatoId,
      {
        etapa: texto(f, "etapa"),
        valor: texto(f, "valor"),
        proximoContato: texto(f, "proximo"),
        notas: texto(f, "notas"),
        interesse: texto(f, "interesse"),
        origem: texto(f, "origem"),
        responsavel: texto(f, "responsavel"),
        email: texto(f, "email"),
        etiquetas: texto(f, "etiquetas"),
        motivoPerda: texto(f, "motivoPerda"),
      },
      autor,
    ),
  );
}

export async function acaoAnotar(contatoId: string, _: Resultado, f: FormData): Promise<Resultado> {
  return fazer("Anotado.", async (id, autor) => anotarNoCrm(await db(), id, contatoId, texto(f, "texto"), autor));
}

export async function acaoCriarTarefa(contatoId: string, _: Resultado, f: FormData): Promise<Resultado> {
  return fazer("Tarefa criada.", async (id, autor) => criarTarefaCrm(await db(), id, contatoId, { texto: texto(f, "texto"), venceEm: texto(f, "venceEm") }, autor));
}

export async function acaoCriarContato(_: Resultado, f: FormData): Promise<Resultado> {
  return fazer("Contato criado.", async (id, autor) =>
    criarContatoCrm(await db(), id, { nome: texto(f, "nome"), telefone: texto(f, "telefone"), interesse: texto(f, "interesse"), origem: texto(f, "origem"), valor: texto(f, "valor") }, autor),
  );
}

export async function acaoSalvarEtapas(_: Resultado, f: FormData): Promise<Resultado> {
  const nomes = f.getAll("nome").map(String);
  const chaves = f.getAll("chave").map(String);
  const tipos = f.getAll("tipo").map(String);
  return fazer("Funil salvo.", async (id) =>
    salvarEtapas(
      await db(),
      id,
      nomes.map((nome, i) => ({ nome, chave: chaves[i] || undefined, tipo: (["ganho", "perdido"].includes(tipos[i]) ? tipos[i] : "aberta") as TipoEtapa })),
    ),
  );
}
