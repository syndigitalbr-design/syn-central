import { createHash, randomUUID } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicaRegras, clinicas, preferencias, type Horarios } from "@/db/schema";
import { lerConfigAgenda, salvarConfigAgenda, servicoDaLista, horariosEmTexto, COMBINADOS } from "./agenda-config";
import { avisarTelaMudou } from "./ao-vivo";
import { registrarAuditoria } from "./auditoria";
import { blocoBase } from "./ia-contexto";
import { custoDoUso, tokensEscritos, tokensLidos } from "./ia-modelos";
import { entradaDaFerramenta } from "./ia-ferramenta";
import { lerChave } from "./integracoes/chaves";
import { criarClienteIa, type ClienteIa } from "./simulador";

/**
 * TUDO CONECTADO: PROMPT × AGENDA × BASE (10/12/2026, pedido do Matheus: "o que for melhor pra IA deixa
 * pra IA e sistema deixa pra SISTEMA").
 *
 *  - IA (entender texto): ao publicar o prompt, uma IA lê o prompt, a base de dados e o que está na aba
 *    Agenda e aponta o que NÃO BATE (ex.: "no prompt a limpeza dura 1h; na Agenda, 30 min").
 *  - SISTEMA (contas e regras): os horários livres continuam calculados pelo código, com a aba Agenda.
 *    Cada divergência vem como um ajuste estruturado; ao clicar "Usar o do prompt", o código aplica na
 *    Agenda (com validação e Auditoria). Nada muda sozinho.
 *
 * Fica em `preferencias` (`sincronia:<clinicaId>`), sem mudar tabelas.
 */
export const MODELO_SINCRONIA = "claude-sonnet-5-5";
const chave = (clinicaId: string) => `sincronia:${clinicaId}`;
const DIAS = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"] as const;
type Dia = (typeof DIAS)[number];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** O que o sistema sabe aplicar sozinho. "aviso" = só avisa (ex.: prompt e base dizem coisas diferentes). */
export const TIPOS_AJUSTE = ["servico_duracao", "servico_preco", "servico_novo", "horario_dia", "antecedencia", "combinado", "dia_fechado", "aviso"] as const;
export type TipoAjuste = (typeof TIPOS_AJUSTE)[number];

export type Ajuste = {
  id: string;
  tipo: TipoAjuste;
  /** Frase para gente: "No prompt: … · Na Agenda: …". */
  explicacao: string;
  servico?: string;
  duracaoMin?: number;
  preco?: string;
  dia?: Dia;
  /** [["08:00","12:00"], …]; vazio = fechado nesse dia. */
  faixas?: [string, string][];
  antecedenciaMin?: number;
  combinado?: string;
  texto?: string;
  de?: string;
  ate?: string;
  motivo?: string;
  estado: "aberto" | "aplicado" | "ignorado";
};

export type Sincronia = { em: string; hashPrompt: string; ajustes: Ajuste[]; erro?: string };

const hash = (t: string) => createHash("sha256").update(t).digest("hex").slice(0, 16);

export async function lerSincronia(db: Db, clinicaId: string): Promise<Sincronia | null> {
  const [p] = await db.select({ v: preferencias.valor }).from(preferencias).where(eq(preferencias.chave, chave(clinicaId)));
  return (p?.v as Sincronia | undefined) ?? null;
}

async function gravar(db: Db, adminId: string | null, clinicaId: string, s: Sincronia) {
  await db
    .insert(preferencias)
    .values({ chave: chave(clinicaId), valor: s, atualizadoPor: adminId })
    .onConflictDoUpdate({ target: preferencias.chave, set: { valor: s, atualizadoEm: new Date(), atualizadoPor: adminId } });
  avisarTelaMudou();
}

/** A ferramenta que obriga a IA a devolver a lista no formato que o sistema entende. */
const FERRAMENTA: Anthropic.Beta.Messages.BetaTool = {
  name: "divergencias",
  description: "Lista o que o PROMPT diz e que a AGENDA (ou a BASE) diz diferente ou não tem. Uma entrada por diferença. Lista vazia se tudo bate.",
  input_schema: {
    type: "object",
    properties: {
      itens: {
        type: "array",
        items: {
          type: "object",
          properties: {
            tipo: {
              type: "string",
              enum: [...TIPOS_AJUSTE],
              description:
                "servico_duracao (duração diferente), servico_preco (preço diferente), servico_novo (serviço no prompt que falta na Agenda), horario_dia (horário de atendimento de um dia diferente), antecedencia (antecedência mínima para marcar), combinado (regra de cancelamento, atraso, preparo, pagamento, chegada, confirmação ou outros), dia_fechado (data ou período sem atendimento), aviso (qualquer outra contradição, inclusive prompt × base de dados; o sistema não aplica, só mostra).",
            },
            explicacao: { type: "string", description: 'Uma frase simples, para leigo: "No prompt: … · Na Agenda: …".' },
            servico: { type: "string" },
            duracaoMin: { type: "integer" },
            preco: { type: "string", description: 'Como no prompt, ex.: "R$ 150".' },
            dia: { type: "string", enum: [...DIAS] },
            faixas: { type: "array", items: { type: "array", items: { type: "string" } }, description: 'Faixas do dia como no prompt, ex.: [["08:00","12:00"],["14:00","18:00"]]; [] = fechado.' },
            antecedenciaMin: { type: "integer", description: "Em minutos." },
            combinado: { type: "string", enum: COMBINADOS.map((c) => c.id) },
            texto: { type: "string", description: "Para combinado: o texto como deve ficar." },
            de: { type: "string", description: "AAAA-MM-DD" },
            ate: { type: "string", description: "AAAA-MM-DD" },
            motivo: { type: "string" },
          },
          required: ["tipo", "explicacao"],
        },
      },
    },
    required: ["itens"],
  },
};

const SISTEMA = [
  "Você confere a configuração de uma IA de atendimento no WhatsApp de uma empresa.",
  "Recebe: o PROMPT (instruções escritas pela equipe), a AGENDA (o que o sistema usa para calcular horários livres e marcar: serviços com duração e preço, horário de atendimento por dia, antecedência, combinados, dias fechados) e a BASE DE DADOS.",
  "Aponte SÓ contradições ou faltas reais entre o que o prompt afirma e o que a agenda/base têm. O prompt é a referência da equipe: proponha a agenda ficar igual ao prompt.",
  "Não aponte o que o prompt não menciona. Não invente valores: use exatamente o que está escrito. Não repita a mesma diferença. Se tudo bate, devolva lista vazia.",
  "Responda chamando a ferramenta divergencias.",
].join("\n");

export type DepsSincronia = { criar?: (chave: string) => ClienteIa; chave?: (db: Db) => Promise<string | undefined>; agora?: () => Date };

/**
 * Confere o prompt publicado com a Agenda e a base (roda depois de publicar e no botão "Conferir de
 * novo"). Falha da IA não quebra nada: fica gravado o erro e a tela mostra.
 */
export async function conferirSincronia(db: Db, adminId: string | null, clinicaId: string, deps: DepsSincronia = {}): Promise<Sincronia> {
  const [ia] = await db.select({ prompt: clinicaIa.prompt, limite: clinicaIa.limiteMensalCentavos, gasto: clinicaIa.gastoMesCentavos }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  const prompt = ia?.prompt?.trim() ?? "";
  const em = (deps.agora?.() ?? new Date()).toISOString();
  if (!prompt) {
    const s: Sincronia = { em, hashPrompt: hash(""), ajustes: [] };
    await gravar(db, adminId, clinicaId, s);
    return s;
  }
  const [cfg, [regras], [cli], base] = await Promise.all([
    lerConfigAgenda(db, clinicaId),
    db.select({ horarios: clinicaRegras.horarios }).from(clinicaRegras).where(eq(clinicaRegras.clinicaId, clinicaId)),
    db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, clinicaId)),
    blocoBase(db, clinicaId),
  ]);
  const agenda = {
    servicos: cfg.servicos.map((s) => ({ nome: s.nome, duracaoMin: s.duracaoMin, preco: s.preco })),
    horarioDeAtendimento: Object.values(regras?.horarios ?? {}).some((f) => (f ?? []).length) ? horariosEmTexto(regras!.horarios) : "não preenchido (o sistema usa o padrão)",
    antecedenciaMinimaMin: cfg.antecedenciaMin,
    combinados: cfg.combinados,
    diasFechados: cfg.bloqueios,
  };
  try {
    const k = await (deps.chave ?? ((b: Db) => lerChave(b, "ANTHROPIC_API_KEY")))(db);
    if (!k) throw new Error("Falta a chave da Anthropic (Configurações → APIs).");
    const r = await (deps.criar ?? criarClienteIa)(k).beta.messages.create(
      {
        model: MODELO_SINCRONIA,
        max_tokens: 4000,
        system: `${SISTEMA}\n\nResponda SEMPRE chamando a ferramenta "divergencias" (nunca só em texto).`,
        tools: [FERRAMENTA],
        // o Sonnet 5.5 não aceita OBRIGAR a ferramenta (erro 400 com type "tool"): pede no sistema
      tool_choice: { type: "auto" },
        messages: [{ role: "user", content: `EMPRESA: ${cli?.nome ?? ""}\n\n=== PROMPT ===\n${prompt.slice(0, 60_000)}\n\n=== AGENDA (JSON) ===\n${JSON.stringify(agenda)}\n\n=== BASE DE DADOS ===\n${base.slice(0, 40_000) || "(vazia)"}` }],
      },
      { timeout: 90_000, maxRetries: 1 },
    );
    const { contarCusto } = await import("./ia-atendente");
    await contarCusto(db, clinicaId, Math.round((custoDoUso(MODELO_SINCRONIA, r.usage) ?? 0) * 1_000_000), { tipo: "outro", modelo: MODELO_SINCRONIA, entrada: tokensLidos(r.usage), saida: tokensEscritos(r.usage) });
    const uso = { input: entradaDaFerramenta(r.content) } as { input?: { itens?: unknown } };
    const ajustes = limparAjustes(uso?.input?.itens);
    const s: Sincronia = { em, hashPrompt: hash(prompt), ajustes };
    await gravar(db, adminId, clinicaId, s);
    return s;
  } catch (e) {
    const s: Sincronia = { em, hashPrompt: hash(prompt), ajustes: [], erro: e instanceof Error ? e.message : "A conferência falhou." };
    await gravar(db, adminId, clinicaId, s);
    return s;
  }
}

/** O que veio da IA passa por aqui: só fica o que o sistema entende e com valores válidos. */
export function limparAjustes(bruto: unknown): Ajuste[] {
  if (!Array.isArray(bruto)) return [];
  const txt = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const int = (v: unknown, min: number, max: number) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : undefined);
  const out: Ajuste[] = [];
  for (const b of bruto.slice(0, 40)) {
    if (!b || typeof b !== "object") continue;
    const i = b as Record<string, unknown>;
    const tipo = TIPOS_AJUSTE.includes(i.tipo as TipoAjuste) ? (i.tipo as TipoAjuste) : null;
    const explicacao = txt(i.explicacao, 400);
    if (!tipo || !explicacao) continue;
    const a: Ajuste = { id: randomUUID(), tipo, explicacao, estado: "aberto" };
    if (tipo === "servico_duracao" || tipo === "servico_preco" || tipo === "servico_novo") {
      a.servico = txt(i.servico, 120);
      if (!a.servico) continue;
      a.duracaoMin = int(i.duracaoMin, 5, 720);
      a.preco = txt(i.preco, 60) || undefined;
      if (tipo === "servico_duracao" && !a.duracaoMin) continue;
      if (tipo === "servico_preco" && !a.preco) continue;
    } else if (tipo === "horario_dia") {
      if (!DIAS.includes(i.dia as Dia) || !Array.isArray(i.faixas)) continue;
      const faixas = (i.faixas as unknown[]).filter((f): f is [string, string] => Array.isArray(f) && f.length === 2 && HORA.test(String(f[0])) && HORA.test(String(f[1])) && String(f[0]) < String(f[1]));
      if (faixas.length !== (i.faixas as unknown[]).length) continue;
      a.dia = i.dia as Dia;
      a.faixas = faixas.slice(0, 4);
    } else if (tipo === "antecedencia") {
      a.antecedenciaMin = int(i.antecedenciaMin, 0, 60 * 24 * 30);
      if (a.antecedenciaMin === undefined) continue;
    } else if (tipo === "combinado") {
      if (!COMBINADOS.some((c) => c.id === i.combinado)) continue;
      a.combinado = i.combinado as string;
      a.texto = txt(i.texto, 1000);
      if (!a.texto) continue;
    } else if (tipo === "dia_fechado") {
      if (!DATA.test(String(i.de)) || !DATA.test(String(i.ate ?? i.de))) continue;
      a.de = String(i.de);
      a.ate = String(i.ate ?? i.de);
      if (a.ate < a.de) continue;
      a.motivo = txt(i.motivo, 120);
    }
    out.push(a);
  }
  return out;
}

/** "Usar o do prompt" (aplicar = true) ou "Manter como está" (aplicar = false). O SISTEMA aplica. */
export async function resolverAjuste(db: Db, adminId: string | null, clinicaId: string, ajusteId: string, aplicar: boolean) {
  const s = await lerSincronia(db, clinicaId);
  const a = s?.ajustes.find((x) => x.id === ajusteId);
  if (!s || !a) throw new Error("Esse ajuste não existe mais. Clique em Conferir de novo.");
  if (a.estado !== "aberto") return a.estado;
  if (aplicar) {
    if (a.tipo === "aviso") throw new Error("Esse item é só um aviso: corrija o texto do prompt ou da base.");
    if (a.tipo === "horario_dia") {
      const [r] = await db.select({ horarios: clinicaRegras.horarios }).from(clinicaRegras).where(eq(clinicaRegras.clinicaId, clinicaId));
      const horarios: Partial<Horarios> = { ...(r?.horarios ?? {}), [a.dia!]: a.faixas ?? [] };
      await db.update(clinicaRegras).set({ horarios }).where(eq(clinicaRegras.clinicaId, clinicaId));
      await registrarAuditoria(db, { adminId, acao: "regras.salvar", alvo: clinicaId, antes: { horarios: r?.horarios }, depois: { horarios, origem: "sincronia" }, sucesso: true });
      const { esquecerAgenda } = await import("./agenda-ia");
      esquecerAgenda(clinicaId);
    } else {
      const cfg = await lerConfigAgenda(db, clinicaId);
      const servicos = [...cfg.servicos];
      if (a.tipo === "servico_duracao" || a.tipo === "servico_preco" || a.tipo === "servico_novo") {
        const achado = servicoDaLista(a.servico!, servicos);
        const i = achado ? servicos.indexOf(achado) : -1;
        if (i >= 0) servicos[i] = { ...servicos[i], ...(a.duracaoMin ? { duracaoMin: a.duracaoMin } : {}), ...(a.preco ? { preco: a.preco } : {}) };
        else servicos.push({ nome: a.servico!, duracaoMin: a.duracaoMin ?? 30, preco: a.preco ?? "", observacao: "" });
      }
      await salvarConfigAgenda(db, adminId, clinicaId, {
        ...cfg,
        servicos,
        antecedenciaMin: a.tipo === "antecedencia" ? a.antecedenciaMin : cfg.antecedenciaMin,
        combinados: a.tipo === "combinado" ? { ...cfg.combinados, [a.combinado!]: a.texto } : cfg.combinados,
        bloqueios: a.tipo === "dia_fechado" ? [...cfg.bloqueios, { de: a.de!, ate: a.ate!, motivo: a.motivo ?? "" }] : cfg.bloqueios,
      });
    }
  }
  a.estado = aplicar ? "aplicado" : "ignorado";
  await gravar(db, adminId, clinicaId, s);
  await registrarAuditoria(db, { adminId, acao: "ia.sincronia", alvo: clinicaId, depois: { tipo: a.tipo, explicacao: a.explicacao, estado: a.estado }, sucesso: true });
  return a.estado;
}

/** A conferência ainda vale para o prompt publicado agora? (se não, a tela oferece conferir de novo) */
export const sincroniaAtual = (s: Sincronia | null, promptPublicado: string) => !!s && s.hashPrompt === hash(promptPublicado.trim());
