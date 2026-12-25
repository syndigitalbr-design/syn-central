"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirEscrita } from "@/lib/auth/sessao";
import type { ParaDesfazer } from "@/lib/crm-prospeccao-base";
import {
  adicionarNota,
  atualizarContato,
  criarContato,
  type DadosContato,
  type Etapa,
  moverEtapa,
  virarClinica,
} from "@/lib/crm";

/**
 * Depois de mudar algo da Operação: atualiza as telas e, no modo "agenda integrada ao Google",
 * leva as tarefas novas/mudadas para o Google da SYN logo depois da resposta (sem atrasar a tela).
 */
function atualizarOperacao() {
  revalidatePath("/operacao", "layout");
  levarAoGoogle();
}
function levarAoGoogle() {
  after(async () => {
    const { sincronizarSemErro } = await import("@/lib/crm-google");
    await sincronizarSemErro(await db());
  });
}

const campos = (form: FormData): DadosContato => ({
  empresa: String(form.get("empresa") ?? ""),
  responsavel: String(form.get("responsavel") ?? ""),
  telefone: String(form.get("telefone") ?? ""),
  email: String(form.get("email") ?? ""),
  nicho: String(form.get("nicho") ?? ""),
  cidade: String(form.get("cidade") ?? ""),
  origem: String(form.get("origem") ?? ""),
  etapa: String(form.get("etapa") ?? "lead_frio") as Etapa,
  valorMensal: String(form.get("valorMensal") ?? ""),
  proximoContato: String(form.get("proximoContato") ?? ""),
  observacoes: String(form.get("observacoes") ?? ""),
});

export async function acaoNovoContato(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let id: string;
  try {
    id = await criarContato(await db(), admin.id, campos(form));
  } catch (e) {
    if (e instanceof z.ZodError) return { erro: e.issues[0]?.message ?? "Dados inválidos." };
    throw e;
  }
  revalidatePath("/operacao");
  redirect(`/operacao/${id}`);
}

export async function acaoSalvarContato(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Contato salvo.", async () => atualizarContato(await db(), admin.id, id, campos(form)));
  atualizarOperacao();
  return r;
}

export async function acaoMoverEtapa(id: string, etapa: Etapa): Promise<void> {
  const admin = await exigirEscrita();
  await moverEtapa(await db(), admin.id, id, etapa);
  atualizarOperacao();
}

export async function acaoNota(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("Anotação salva.", async () =>
    adicionarNota(await db(), admin.id, id, String(form.get("texto") ?? "")),
  );
  revalidatePath(`/operacao/${id}`);
  return r;
}

export async function acaoVirarClinica(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  let clinicaId: string;
  try {
    clinicaId = await virarClinica(await db(), admin.id, id);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para criar o cliente." };
  }
  revalidatePath("/", "layout");
  redirect(`/clinicas/${clinicaId}`);
}

/** Registrar contato com o lead (etapa 3): interação + resultado + próximo passo. */
export async function acaoRegistrarInteracao(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { registrarInteracao } = await import("@/lib/crm-interacoes");
  const { NOMES_ETAPA } = await import("@/lib/crm");
  let etapa = "";
  const r = await tentar("", async () => {
    const x = await registrarInteracao(await db(), admin.id, id, {
      tipo: String(form.get("tipo") ?? "") as never,
      resultado: String(form.get("resultado") ?? "") as never,
      conteudo: String(form.get("conteudo") ?? ""),
      proximoPasso: String(form.get("proximoPasso") ?? ""),
      proximoTipo: String(form.get("proximoTipo") ?? "followup") as never,
    });
    etapa = NOMES_ETAPA[x.etapa];
  });
  atualizarOperacao();
  if (r?.erro) return r;
  return { ok: `Registrado. O lead está em “${etapa}”.` };
}

/** Pedido do site: "Já chamei" tira o lead da faixa de urgentes (lib/site/pedidos.ts). */
export async function acaoJaChamei(contatoId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { marcarPedidoChamado } = await import("@/lib/site/pedidos");
  const r = await tentar("Boa! Saiu da lista de urgentes.", async () => marcarPedidoChamado(await db(), admin.id, contatoId));
  atualizarOperacao();
  return r;
}

// ── Etapa 4: Hoje, Follow-ups, Prospecção ──
export async function acaoConcluirTarefa(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { concluirTarefa } = await import("@/lib/crm-hoje");
  const r = await tentar("Feito!", async () => concluirTarefa(await db(), admin.id, id));
  atualizarOperacao();
  return r;
}

export async function acaoAdiar(ids: string[], dias: number): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { adiarLeads } = await import("@/lib/crm-hoje");
  let n = 0;
  const r = await tentar("", async () => {
    n = await adiarLeads(await db(), admin.id, ids, dias);
  });
  atualizarOperacao();
  return r?.erro ? r : { ok: `${n} ${n === 1 ? "lead adiado" : "leads adiados"} em ${dias} ${dias === 1 ? "dia" : "dias"}.` };
}

export async function acaoResponsavel(ids: string[], responsavelId: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { definirResponsavel } = await import("@/lib/crm-hoje");
  const r = await tentar("Responsável trocado.", async () =>
    definirResponsavel(await db(), admin.id, ids, /^[0-9a-f-]{36}$/i.test(responsavelId) ? responsavelId : null),
  );
  atualizarOperacao();
  return r;
}

export async function acaoImportarLeads(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || !arquivo.size) return { erro: "Escolha a planilha (.csv)." };
  if (arquivo.size > 900_000) return { erro: "Planilha grande demais (máx. ~900 KB). Divida em partes." };
  const { importarLeads } = await import("@/lib/crm-hoje");
  try {
    const r = await importarLeads(await db(), admin.id, await arquivo.text(), String(form.get("canal") ?? "outro"));
    atualizarOperacao();
    const partes = [`${r.criados} ${r.criados === 1 ? "lead importado" : "leads importados"}`];
    if (r.duplicados.length) partes.push(`${r.duplicados.length} já existiam e ficaram de fora (${r.duplicados.slice(0, 5).join(", ")}${r.duplicados.length > 5 ? "…" : ""})`);
    if (r.erros.length) partes.push(`${r.erros.length} com problema: ${r.erros.slice(0, 3).join(" ")}`);
    return r.criados || r.duplicados.length ? { ok: `${partes.join(". ")}.` } : { erro: partes.join(". ") };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para importar." };
  }
}

// ── Agenda (etapa 5) ──
export type NovaTarefa = { tipo: string; titulo: string; inicio: string; fim: string | null; contatoId: string | null; localOuLink: string | null };

export async function acaoCriarTarefa(d: NovaTarefa): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { criarTarefa } = await import("@/lib/crm-agenda");
  const r = await tentar("Tarefa criada.", async () =>
    criarTarefa(await db(), admin.id, { ...d, inicio: new Date(d.inicio), fim: d.fim ? new Date(d.fim) : null }),
  );
  atualizarOperacao();
  return r;
}

export async function acaoMoverTarefa(id: string, inicio: string, fim: string | null): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { moverTarefa } = await import("@/lib/crm-agenda");
  const r = await tentar("Remarcada.", async () => moverTarefa(await db(), admin.id, id, new Date(inicio), fim ? new Date(fim) : null));
  atualizarOperacao();
  return r;
}

export async function acaoExcluirTarefa(id: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { excluirTarefa } = await import("@/lib/crm-agenda");
  const r = await tentar("Tarefa excluída.", async () => excluirTarefa(await db(), admin.id, id));
  atualizarOperacao();
  return r;
}

export async function acaoConcluir(id: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { concluirTarefa } = await import("@/lib/crm-hoje");
  const r = await tentar("Feito!", async () => concluirTarefa(await db(), admin.id, id));
  atualizarOperacao();
  return r;
}

// ── Cadências e modelos (etapa 6) ──
export async function acaoSalvarCadencia(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { lerPassos, salvarCadencia } = await import("@/lib/crm-cadencias");
  const r = await tentar("Cadência salva.", async () =>
    salvarCadencia(await db(), admin.id, {
      id: String(form.get("id") ?? "") || null,
      nome: String(form.get("nome") ?? ""),
      ativa: form.get("ativa") === "on",
      passos: lerPassos(String(form.get("passos") ?? "[]")),
    }),
  );
  atualizarOperacao();
  return r;
}

export async function acaoExcluirCadencia(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { excluirCadencia } = await import("@/lib/crm-cadencias");
  const r = await tentar("Cadência excluída.", async () => excluirCadencia(await db(), admin.id, id));
  atualizarOperacao();
  return r;
}

export async function acaoSalvarModelo(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarModelo } = await import("@/lib/crm-cadencias");
  const r = await tentar("Modelo salvo.", async () =>
    salvarModelo(await db(), admin.id, {
      id: String(form.get("id") ?? "") || null,
      canal: String(form.get("canal") ?? ""),
      nome: String(form.get("nome") ?? ""),
      texto: String(form.get("texto") ?? ""),
    }),
  );
  atualizarOperacao();
  return r;
}

export async function acaoExcluirModelo(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { excluirModelo } = await import("@/lib/crm-cadencias");
  const r = await tentar("Modelo excluído.", async () => excluirModelo(await db(), admin.id, id));
  atualizarOperacao();
  return r;
}

export async function acaoColocarNaCadencia(ids: string[], cadenciaId: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { colocarNaCadencia } = await import("@/lib/crm-cadencias");
  let n = 0;
  const r = await tentar("", async () => {
    n = await colocarNaCadencia(await db(), admin.id, ids, cadenciaId);
  });
  atualizarOperacao();
  if (r?.erro) return r;
  const fora = ids.length - n;
  return { ok: `${n} ${n === 1 ? "lead entrou" : "leads entraram"} na cadência.${fora ? ` ${fora} já ${fora === 1 ? "estava" : "estavam"} nela.` : ""} As tarefas estão na Agenda.` };
}

export async function acaoPausarCadencia(vinculoId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { pausarVinculo } = await import("@/lib/crm-cadencias");
  const r = await tentar("Pausada.", async () => pausarVinculo(await db(), admin.id, vinculoId));
  atualizarOperacao();
  return r;
}

export async function acaoTirarDaCadencia(vinculoId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { tirarDaCadencia } = await import("@/lib/crm-cadencias");
  const r = await tentar("Tirado da cadência.", async () => tirarDaCadencia(await db(), admin.id, vinculoId));
  atualizarOperacao();
  return r;
}

// ── Mineração (etapa 8) ──
export async function acaoCadastroRapido(linhas: Record<string, string>[], canalPadrao: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  const uteis = linhas.filter((l) => Object.values(l).some((v) => v?.trim()));
  if (!uteis.length) return { erro: "Preencha pelo menos uma linha (o nome da empresa)." };
  if (uteis.length > 200) return { erro: "No máximo 200 linhas por vez (para mais, use a planilha)." };
  const { cadastrarLinhas } = await import("@/lib/crm-hoje");
  try {
    const r = await cadastrarLinhas(await db(), admin.id, uteis, canalPadrao, "crm.minerar");
    atualizarOperacao();
    const partes = [`${r.criados} ${r.criados === 1 ? "lead cadastrado" : "leads cadastrados"}`];
    if (r.duplicados.length) partes.push(`${r.duplicados.length} já existiam e ficaram de fora (${r.duplicados.slice(0, 5).join(", ")})`);
    if (r.erros.length) partes.push(r.erros.slice(0, 3).join(" "));
    return r.criados ? { ok: `${partes.join(". ")}.` } : { erro: partes.join(". ") };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para cadastrar." };
  }
}

export async function acaoResultadoSessao(contatoId: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { registrarNaSessao } = await import("@/lib/crm-mineracao");
  const resultado = String(form.get("resultado") ?? "");
  const r = await tentar("Registrado! Próximo lead.", async () =>
    registrarNaSessao(await db(), admin.id, contatoId, {
      tipo: String(form.get("tipo") ?? ""),
      resultado,
      observacao: String(form.get("observacao") ?? ""),
      quando: String(form.get("quando") ?? ""),
    }),
  );
  atualizarOperacao();
  return r;
}

// ── Metas ──
export async function acaoSalvarMeta(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarMeta } = await import("@/lib/crm-metas");
  const pessoa = String(form.get("pessoa") ?? "");
  const base = { periodo: String(form.get("periodo") ?? ""), tipo: String(form.get("tipo") ?? ""), alvo: Number(form.get("alvo")) };
  // "cada" (03/12/2026): a mesma meta para cada pessoa da equipe, de uma vez
  if (pessoa === "cada") {
    const { admins } = await import("@/db/schema");
    const banco = await db();
    const pessoas = await banco.select({ id: admins.id }).from(admins);
    const r = await tentar(`Meta criada para ${pessoas.length} ${pessoas.length === 1 ? "pessoa" : "pessoas"}.`, async () => {
      for (const p of pessoas) await salvarMeta(banco, admin.id, { pessoaId: p.id, ...base });
    });
    atualizarOperacao();
    revalidatePath("/inicio");
    return r;
  }
  const r = await tentar("Meta salva.", async () =>
    salvarMeta(await db(), admin.id, {
      pessoaId: /^[0-9a-f-]{36}$/i.test(pessoa) ? pessoa : null,
      ...base,
    }),
  );
  atualizarOperacao();
  revalidatePath("/inicio");
  return r;
}

export async function acaoExcluirMeta(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { excluirMeta } = await import("@/lib/crm-metas");
  const r = await tentar("Meta tirada.", async () => excluirMeta(await db(), admin.id, id));
  atualizarOperacao();
  revalidatePath("/inicio");
  return r;
}

// ── Follow-up com IA dos leads da SYN ──
/** A IA escreve a mensagem; volta em `ok` (nada é enviado). */
export async function acaoEscreverFollowup(contatoId: string, canal: string, instrucao: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { escreverFollowup } = await import("@/lib/crm-ia-followup");
  const { lerChave } = await import("@/lib/integracoes/chaves");
  const { criarClienteIa } = await import("@/lib/simulador");
  const banco = await db();
  const chave = await lerChave(banco, "ANTHROPIC_API_KEY");
  if (!chave) return { erro: "Falta a chave da Anthropic em Configurações → APIs." };
  try {
    return { ok: await escreverFollowup(banco, criarClienteIa(chave), contatoId, canal, instrucao, { quem: admin.nome.trim().split(/\s+/)[0] }) };
  } catch (e) {
    return { erro: e instanceof Error ? e.message.slice(0, 200) : "A IA não respondeu. Tente de novo." };
  }
}

/** O modelo da mensagem que a IA segue (aba Prospectar). Vazio volta ao padrão. */
export async function acaoSalvarModeloMensagem(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarModeloMensagem } = await import("@/lib/crm-ia-followup");
  await salvarModeloMensagem(await db(), admin.id, String(form.get("modelo") ?? ""));
  atualizarOperacao();
  return { ok: "Modelo salvo. As próximas mensagens da IA seguem ele." };
}

// ── Reuniões (Google Meet) ──
export async function acaoCriarReuniao(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { criarReuniao } = await import("@/lib/crm-google");
  const agora = form.get("quando_tipo") !== "agendar";
  const lead = String(form.get("lead") ?? "");
  try {
    const r = await criarReuniao(await db(), admin.id, {
      titulo: String(form.get("titulo") ?? ""),
      contatoId: /^[0-9a-f-]{36}$/i.test(lead) ? lead : null,
      quando: agora ? null : String(form.get("quando") ?? ""),
      duracaoMin: Number(form.get("duracao") ?? 30),
      convidados: String(form.get("convidados") ?? ""),
      pauta: String(form.get("pauta") ?? ""),
    });
    atualizarOperacao();
    return { ok: `Reunião criada: ${r.link}${r.noGoogle ? " · Está no Google Agenda da SYN e os convidados receberam o convite." : r.avisoGoogle ? ` · Atenção: ${r.avisoGoogle}` : ""}` };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para criar a reunião." };
  }
}

/** Registrar reunião sem sala do Meet (já aconteceu, ou sem horário específico). 03/12/2026 */
export async function acaoRegistrarReuniao(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { registrarReuniao } = await import("@/lib/reunioes");
  const lead = String(form.get("lead") ?? "");
  const r = await tentar("Reunião registrada.", async () => {
    await registrarReuniao(await db(), admin.id, {
      titulo: String(form.get("titulo") ?? ""),
      contatoId: /^[0-9a-f-]{36}$/i.test(lead) ? lead : null,
      dia: String(form.get("dia") ?? ""),
      hora: String(form.get("hora") ?? ""),
      duracaoMin: Number(form.get("duracao") ?? 0),
      local: String(form.get("local") ?? ""),
    });
  });
  atualizarOperacao();
  return r;
}

export async function acaoDuracaoReuniao(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { mudarDuracaoReuniao } = await import("@/lib/reunioes");
  const r = await tentar("Duração salva.", async () => mudarDuracaoReuniao(await db(), admin.id, id, Number(form.get("minutos") ?? 0)));
  atualizarOperacao();
  return r;
}

// ── Apagar lead e cancelar reunião ──
export async function acaoApagarLeads(ids: string[]): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { apagarLeads } = await import("@/lib/crm-google");
  let n = 0;
  const r = await tentar("", async () => {
    n = await apagarLeads(await db(), admin.id, ids);
  });
  atualizarOperacao();
  return r?.erro ? r : { ok: `${n} ${n === 1 ? "lead apagado" : "leads apagados"}.` };
}

/** Apaga um lead pela ficha e volta para a Operação. */
export async function acaoApagarLead(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { apagarLeads } = await import("@/lib/crm-google");
  try {
    await apagarLeads(await db(), admin.id, [id]);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para apagar." };
  }
  atualizarOperacao();
  redirect("/operacao");
}

export async function acaoCancelarReuniao(tarefaId: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { cancelarReuniao } = await import("@/lib/crm-google");
  try {
    const r = await cancelarReuniao(await db(), admin.id, tarefaId);
    atualizarOperacao();
    return r.avisoGoogle ? { erro: `Tirada do painel, mas ${r.avisoGoogle}` } : { ok: "Reunião cancelada. Os convidados receberam o aviso do Google." };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para cancelar." };
  }
}

/** Chama sócios para entrar na reunião: aparece um aviso grande na tela deles (vale 15 min). */
export async function acaoChamarParaReuniao(tarefaId: string, ids: string[]): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { randomUUID } = await import("node:crypto");
  const { eq } = await import("drizzle-orm");
  const { crmTarefas } = await import("@/db/schema");
  const { chamarParaReuniao } = await import("@/lib/ao-vivo");
  const para = [...new Set(ids)].filter((i) => /^[0-9a-f-]{36}$/i.test(i) && i !== admin.id);
  if (!para.length) return { erro: "Escolha quem chamar." };
  const [t] = await (await db()).select().from(crmTarefas).where(eq(crmTarefas.id, tarefaId));
  if (!t?.localOuLink || !/^https?:\/\//.test(t.localOuLink)) return { erro: "Essa reunião não tem link." };
  chamarParaReuniao({
    id: randomUUID(),
    deId: admin.id,
    deNome: admin.nome.trim().split(/\s+/)[0],
    para,
    titulo: t.titulo,
    link: t.localOuLink,
    quando: new Date().toISOString(),
  });
  return { ok: para.length === 1 ? "Chamado enviado." : `Chamado enviado para ${para.length} pessoas.` };
}

/** Nova atividade de uma pessoa (aba Metas). */
export async function acaoNovaAtividade(_: Resultado, f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { criarTarefa } = await import("@/lib/crm-agenda");
  const data = String(f.get("ate") ?? "");
  const r = await tentar("Atividade criada. Ela aparece no Hoje e na Agenda da pessoa.", async () =>
    criarTarefa(await db(), admin.id, {
      tipo: "tarefa",
      titulo: String(f.get("titulo") ?? ""),
      inicio: new Date(`${data || new Date().toISOString().slice(0, 10)}T09:00:00-03:00`),
      fim: null,
      usuarioId: String(f.get("pessoa") ?? "") || admin.id,
    }),
  );
  atualizarOperacao();
  return r;
}

// ── Prospecção com IA e funil (03/12/2026) ──
/** Salva as linhas lidas da tabela colada (já padronizadas no navegador). Grupo = a "origem" de todas. */
export async function acaoSalvarLeadsIa(
  linhas: { empresa: string; nicho: string; cidade: string; bairro: string; whatsapp: string; instagram: string; site: string; porque: string; responsavel: string }[],
  grupo: string,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  if (!linhas.length) return { erro: "Nada para salvar: cole a tabela da IA primeiro." };
  if (linhas.length > 500) return { erro: "No máximo 500 leads por vez." };
  const { cadastrarLinhas } = await import("@/lib/crm-hoje");
  try {
    const r = await cadastrarLinhas(
      await db(),
      admin.id,
      linhas.map((l) => ({
        empresa: l.empresa,
        nicho: l.nicho,
        cidade: l.cidade,
        bairro: l.bairro,
        whatsapp: l.whatsapp,
        instagram: l.instagram,
        site: l.site,
        porque: l.porque,
        contato: l.responsavel,
        origem: grupo.trim(),
      })),
      "google",
      "crm.minerar",
      1,
      admin.id, // 24/12/2026: já caem em "Para chamar" de quem trouxe
    );
    atualizarOperacao();
    const partes = [`${r.criados} ${r.criados === 1 ? "lead salvo" : "leads salvos"}`];
    if (r.duplicados.length) partes.push(`${r.duplicados.length} já existiam e ficaram de fora (${r.duplicados.slice(0, 5).join(", ")}${r.duplicados.length > 5 ? "…" : ""})`);
    if (r.erros.length) partes.push(r.erros.slice(0, 3).join(" "));
    return r.criados ? { ok: `${partes.join(". ")}.` } : { erro: partes.join(". ") };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não deu para salvar." };
  }
}

/** Botão rápido do funil: o que aconteceu com o lead, por qual canal. */
export async function acaoResultadoRapido(contatoId: string, canal: string, resultado: string, quando?: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { registrarRapido } = await import("@/lib/crm-funil");
  const r = await tentar("Registrado.", async () => registrarRapido(await db(), admin.id, contatoId, { canal, resultado, quando }));
  atualizarOperacao();
  return r;
}

// ── Prospecção numa tela só (24/12/2026) ──
/**
 * Um clique em "Mandei por…", "Respondeu" etc. NÃO manda remontar as telas (era o que deixava lento):
 * a própria lista tira o lead na hora, e o painel ao vivo atualiza quem mais estiver olhando.
 */
export async function acaoMarcarProspeccao(contatoId: string, canal: string, resultado: string, quando?: string): Promise<{ erro?: string; desfazer?: ParaDesfazer }> {
  const admin = await exigirEscrita();
  const { marcarProspeccao } = await import("@/lib/crm-prospeccao");
  let desfazer: ParaDesfazer | undefined;
  const r = await tentar("ok", async () => {
    desfazer = await marcarProspeccao(await db(), admin.id, contatoId, { canal, resultado, quando });
  });
  levarAoGoogle();
  return { erro: r?.erro, desfazer };
}

export async function acaoDesfazerProspeccao(dados: ParaDesfazer): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { desfazerProspeccao } = await import("@/lib/crm-prospeccao");
  return tentar("Desfeito.", async () => desfazerProspeccao(await db(), admin.id, dados));
}

// ── Metas refeitas e triagem (09/12/2026) ──
/** Grade de metas de uma pessoa (ou da equipe): um número por "o quê × período"; vazio tira a meta. */
export async function acaoSalvarMetasGrade(_: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarMeta, listarMetas, excluirMeta } = await import("@/lib/crm-metas");
  const banco = await db();
  const quem = String(form.get("quem") ?? "");
  const pessoaId = /^[0-9a-f-]{36}$/i.test(quem) ? quem : null;
  const r = await tentar("Metas salvas.", async () => {
    const atuais = (await listarMetas(banco)).filter((m) => m.pessoaId === pessoaId);
    for (const [k, v] of form.entries()) {
      if (!k.startsWith("m:")) continue;
      const [, tipo, periodo] = k.split(":");
      const alvo = Number(String(v).trim() || 0);
      const ja = atuais.find((m) => m.tipo === tipo && m.periodo === periodo);
      if (!alvo) {
        if (ja) await excluirMeta(banco, admin.id, ja.id);
      } else if (!ja || ja.alvo !== alvo) await salvarMeta(banco, admin.id, { pessoaId, periodo, tipo, alvo });
    }
  });
  atualizarOperacao();
  revalidatePath("/inicio");
  return r;
}

/** Triagem: passa os leads marcados para alguém ("" = devolve ao monte). */
export async function acaoDistribuir(ids: string[], para: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { distribuir } = await import("@/lib/crm-triagem");
  const destino = para === "eu" ? admin.id : /^[0-9a-f-]{36}$/i.test(para) ? para : null;
  const r = await tentar(destino ? "Leads passados." : "Leads devolvidos ao monte.", async () => {
    await distribuir(await db(), admin.id, ids, destino);
  });
  atualizarOperacao();
  return r;
}

/** Triagem: puxa os próximos N do monte para alguém (padrão: quem clicou). */
export async function acaoPuxar(para: string, n: number, grupo: string, nicho: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { puxarDoMonte } = await import("@/lib/crm-triagem");
  const destino = /^[0-9a-f-]{36}$/i.test(para) ? para : admin.id;
  let feitos = 0;
  const r = await tentar("", async () => {
    feitos = await puxarDoMonte(await db(), admin.id, destino, n, { grupo: grupo || undefined, nicho: nicho || undefined });
  });
  atualizarOperacao();
  return r?.erro ? r : { ok: `${feitos} ${feitos === 1 ? "lead puxado" : "leads agora são seus"}. Estão em Para chamar.` };
}
