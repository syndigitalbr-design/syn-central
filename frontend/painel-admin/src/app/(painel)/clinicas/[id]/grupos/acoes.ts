"use server";

import { revalidatePath } from "next/cache";
import type { Resultado } from "@/components/formulario";
import { db } from "@/db";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import { montarN8nDoGrupo } from "@/lib/avisos-grupo";
import { adicionarPessoa, apagarGrupoDoCliente, colocarNosGrupos, criarGrupoDoModelo, removerPessoa, salvarResponsavel, trocarNumeroDaIa, type ListaEquipe } from "@/lib/grupos-cliente";
import { normalizarNumero } from "@/lib/regras";
import { evolution } from "@/lib/integracoes/evolution";
import { n8n } from "@/lib/integracoes/n8n";

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const atualizar = (id: string) => {
  revalidatePath(`/clinicas/${id}/grupos`);
  revalidatePath(`/clinicas/${id}/conversas`);
  revalidatePath(`/clinicas/${id}/ia`);
  revalidatePath("/controle", "layout");
};

export async function acaoResponsavel(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let extra = "";
  const r = await tentar("Responsável salvo e colocado nos grupos do cliente (como administrador).", async () => {
    const banco = await db();
    await salvarResponsavel(banco, admin.id, id, texto(f, "nome"), texto(f, "numero"));
    extra = await entrarNosGrupos(banco, id, "responsavel", texto(f, "numero"));
  });
  if (r?.ok) r.ok += extra;
  atualizar(id);
  return r;
}

const lista = (l: string): ListaEquipe => (l === "vendedores" ? "vendedores" : "observadores");

/** 10/12/2026: quem é cadastrado entra também nos grupos que já existem. Falha vira aviso, não erro. */
async function entrarNosGrupos(banco: Awaited<ReturnType<typeof db>>, id: string, l: ListaEquipe | "responsavel", numeroDigitado: string) {
  const numero = normalizarNumero(numeroDigitado);
  if (!numero) return "";
  try {
    const falhas = await colocarNosGrupos(banco, await evolution(), id, l, numero);
    return falhas.length ? ` Atenção: não entrou em ${falhas.length} grupo(s): ${falhas.join(" · ")}` : "";
  } catch {
    return " (Não deu para colocar nos grupos agora; adicione pelo celular.)";
  }
}

export async function acaoAdicionarPessoa(id: string, l: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let extra = "";
  const r = await tentar("Pessoa adicionada e colocada nos grupos do cliente.", async () => {
    const banco = await db();
    await adicionarPessoa(banco, admin.id, id, lista(l), texto(f, "nome"), texto(f, "numero"));
    extra = await entrarNosGrupos(banco, id, lista(l), texto(f, "numero"));
  });
  if (r?.ok) r.ok += extra;
  atualizar(id);
  return r;
}

export async function acaoRemoverPessoa(id: string, l: string, numero: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Pessoa tirada da lista.", async () => removerPessoa(await db(), admin.id, id, lista(l), numero));
  atualizar(id);
  return r;
}

export async function acaoCriarGrupoModelo(id: string, modelo: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let extra = "";
  const r = await tentar("Grupo criado no WhatsApp e já recebendo os avisos.", async () => {
    const banco = await db();
    const g = await criarGrupoDoModelo(banco, await evolution(), admin.id, id, modelo, { numeroSynId: texto(f, "numeroSyn") || undefined });
    if (g.aviso) extra += ` Atenção: ${g.aviso} Dá para fazer pelo celular.`;
    if (g.funcao !== "avisos") return;
    try {
      await montarN8nDoGrupo(banco, await n8n(), admin.id, g.id);
    } catch {
      extra += " (O fluxo no n8n não foi criado agora; o grupo funciona do mesmo jeito. Dá para montar em Operação → Controle.)";
    }
  });
  if (r?.ok) r.ok += extra;
  atualizar(id);
  return r;
}

export async function acaoTrocarNumeroIa(id: string, grupoId: string, _: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let nome = "";
  const r = await tentar("", async () => {
    nome = await trocarNumeroDaIa(await db(), await evolution(), admin.id, id, grupoId, texto(f, "numeroSyn"));
  });
  if (r?.ok !== undefined) r.ok = `Pronto: agora a IA responde neste grupo pelo ${nome}.`;
  atualizar(id);
  return r;
}

export async function acaoApagarGrupo(id: string, grupoId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let aviso: string | null = null;
  const r = await tentar("Grupo apagado: todos saíram e ele sumiu do painel.", async () => {
    aviso = await apagarGrupoDoCliente(await db(), await evolution(), admin.id, id, grupoId);
  });
  if (r?.ok && aviso) r.ok = `Grupo tirado do painel. Atenção: ${aviso}`;
  atualizar(id);
  return r;
}
