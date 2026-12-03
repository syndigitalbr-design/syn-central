import { and, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, testesIaItens, testesIaRodadas } from "@/db/schema";
import { lerChave } from "./integracoes/chaves";
import {
  custoDoUso,
  modeloDaTabela,
  tokensEscritos,
  tokensLidos,
} from "./ia-modelos";
import { extrairSinais } from "./sinais-ia";
import { criarClienteIa, montarPedidoIa, type ClienteIa } from "./simulador";
import { MAX_POR_RODADA } from "./testes-ia-catalogo";

/**
 * TESTES DA IA ESCOLHIDOS E AVALIADOS PELOS SÓCIOS (03/12/2026, pedido do Matheus: "a bateria está
 * chapada: deixa EU escolher o que testar, ler e clicar se está aprovado ou não, e ter histórico").
 *
 * - Os sócios escolhem mensagens do catálogo (testes-ia-catalogo.ts) e/ou escrevem as próprias.
 * - Cada uma vai para a IA DE VERDADE, com a montagem completa do cliente (segurança, comportamento,
 *   base, agenda e o prompt publicado), uma de cada vez, sem histórico, como um contato novo.
 * - A resposta fica guardada; quem leu clica Aprovar ou Reprovar (com nota, se quiser).
 * - Não vai para o WhatsApp nem para Conversas. O gasto entra no livro de gastos como "simulador".
 * - A rodada roda em segundo plano: a tela vai mostrando as respostas conforme chegam.
 */
export type MensagemTeste = { categoria: string; mensagem: string };

const textoDe = (r: { content: { type: string; text?: string }[] }) =>
  r.content
    .flatMap((b) => (b.type === "text" && b.text ? [b.text] : []))
    .join("");

/** O que a IA sinalizou escondido, em português (aparece como etiqueta na resposta). */
function sinaisEmTexto(s: ReturnType<typeof extrairSinais>) {
  return [
    s.agendamento
      ? `marcaria horário: ${s.agendamento.quando}${s.agendamento.servico ? ` (${s.agendamento.servico})` : ""}`
      : "",
    s.remarcado ? `remarcaria para ${s.remarcado.quando}` : "",
    s.cancelado ? `cancelaria o horário (${s.cancelado})` : "",
    s.equipe ? `chamaria a equipe (${s.equipe})` : "",
  ].filter(Boolean);
}

/** Cria a rodada e começa a rodar em segundo plano. Devolve o id da rodada (ou o motivo de não rodar). */
export async function comecarRodada(
  db: Db,
  clinicaId: string,
  adminId: string | null,
  escolhidas: MensagemTeste[],
  opcoes: {
    criar?: (k: string) => ClienteIa;
    avisar?: () => void;
    esperarTerminar?: boolean;
  } = {},
): Promise<{ ok: true; rodadaId: string } | { ok: false; erro: string }> {
  const mensagens = escolhidas
    .map((m) => ({
      categoria: m.categoria.trim().slice(0, 60),
      mensagem: m.mensagem.trim().slice(0, 1000),
    }))
    .filter((m) => m.mensagem)
    .slice(0, MAX_POR_RODADA);
  if (!mensagens.length)
    return { ok: false, erro: "Escolha pelo menos uma mensagem para testar." };
  const [ia] = await db
    .select({ modelo: clinicaIa.modelo, prompt: clinicaIa.prompt })
    .from(clinicaIa)
    .where(eq(clinicaIa.clinicaId, clinicaId));
  if (!ia) return { ok: false, erro: "Cliente não encontrado." };
  if (!modeloDaTabela(ia.modelo))
    return {
      ok: false,
      erro: "Escolha o modelo da IA (em “Modo IA: modelo e limite”) e salve antes de testar.",
    };
  const chave = await lerChave(db, "ANTHROPIC_API_KEY");
  if (!chave)
    return {
      ok: false,
      erro: "Falta a chave da Anthropic: Configurações → APIs → “Chave da Anthropic (Claude)”.",
    };

  const [rodada] = await db
    .insert(testesIaRodadas)
    .values({ clinicaId, adminId, modelo: ia.modelo })
    .returning({ id: testesIaRodadas.id });
  const itens = await db
    .insert(testesIaItens)
    .values(
      mensagens.map((m, ordem) => ({
        rodadaId: rodada.id,
        ordem,
        categoria: m.categoria,
        mensagem: m.mensagem,
      })),
    )
    .returning({ id: testesIaItens.id, mensagem: testesIaItens.mensagem });

  const trabalho = rodar(
    db,
    clinicaId,
    rodada.id,
    ia,
    itens,
    (opcoes.criar ?? criarClienteIa)(chave),
    opcoes.avisar ?? (() => {}),
  );
  if (opcoes.esperarTerminar) await trabalho;
  else
    void trabalho.catch((e) =>
      console.error("[testes da IA]", e instanceof Error ? e.message : e),
    );
  return { ok: true, rodadaId: rodada.id };
}

async function rodar(
  db: Db,
  clinicaId: string,
  rodadaId: string,
  ia: { modelo: string; prompt: string },
  itens: { id: string; mensagem: string }[],
  cliente: ClienteIa,
  avisar: () => void,
) {
  const { montarSistema } = await import("./ia-contexto");
  const { contarCusto } = await import("./ia-atendente");
  const sistema = await montarSistema(db, clinicaId, ia.prompt, new Date());
  let custoTotal = 0;
  // de 5 em 5 (não estoura o limite da Anthropic e a tela vai enchendo)
  for (let i = 0; i < itens.length; i += 5) {
    await Promise.all(
      itens.slice(i, i + 5).map(async (item) => {
        try {
          const r = await cliente.beta.messages.create(
            montarPedidoIa(ia.modelo, sistema, [], item.mensagem),
          );
          const usd = custoDoUso(ia.modelo, r.usage) ?? 0;
          custoTotal += usd;
          await contarCusto(db, clinicaId, Math.round(usd * 1_000_000), {
            tipo: "simulador",
            modelo: ia.modelo,
            entrada: tokensLidos(r.usage),
            saida: tokensEscritos(r.usage),
          });
          if (r.stop_reason === "refusal") {
            await db
              .update(testesIaItens)
              .set({
                resposta: "",
                erro: "A IA se recusou a responder (filtro de segurança da Anthropic).",
              })
              .where(eq(testesIaItens.id, item.id));
            return;
          }
          const s = extrairSinais(textoDe(r));
          await db
            .update(testesIaItens)
            .set({ resposta: s.texto, sinais: sinaisEmTexto(s) })
            .where(eq(testesIaItens.id, item.id));
        } catch (e) {
          await db
            .update(testesIaItens)
            .set({
              resposta: "",
              erro: (e instanceof Error ? e.message : "erro").slice(0, 300),
            })
            .where(eq(testesIaItens.id, item.id));
        }
      }),
    );
    avisar();
  }
  await db
    .update(testesIaRodadas)
    .set({ custoMicrodolares: Math.round(custoTotal * 1_000_000) })
    .where(eq(testesIaRodadas.id, rodadaId));
  avisar();
}

/** Aprovar ou reprovar uma resposta (null = tirar a avaliação). A nota é opcional. */
export async function avaliarTeste(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  itemId: string,
  d: { avaliacao?: "aprovada" | "reprovada" | null; nota?: string },
) {
  // só itens de rodadas DESTE cliente
  const [item] = await db
    .select({ id: testesIaItens.id })
    .from(testesIaItens)
    .innerJoin(testesIaRodadas, eq(testesIaRodadas.id, testesIaItens.rodadaId))
    .where(
      and(
        eq(testesIaItens.id, itemId),
        eq(testesIaRodadas.clinicaId, clinicaId),
      ),
    );
  if (!item) throw new Error("Esse teste não existe mais. Atualize a página.");
  await db
    .update(testesIaItens)
    .set({
      ...(d.avaliacao !== undefined
        ? {
            avaliacao: d.avaliacao,
            avaliadoPor: adminId,
            avaliadoEm: new Date(),
          }
        : {}),
      ...(d.nota !== undefined ? { nota: d.nota.trim().slice(0, 500) } : {}),
    })
    .where(eq(testesIaItens.id, itemId));
}

export type RodadaTeste = Awaited<ReturnType<typeof rodadasDoCliente>>[number];

/** As últimas rodadas do cliente, com os itens (histórico). */
export async function rodadasDoCliente(db: Db, clinicaId: string, limite = 20) {
  const rodadas = await db
    .select()
    .from(testesIaRodadas)
    .where(eq(testesIaRodadas.clinicaId, clinicaId))
    .orderBy(desc(testesIaRodadas.criadoEm))
    .limit(limite);
  if (!rodadas.length) return [];
  const itens = await db
    .select()
    .from(testesIaItens)
    .where(
      inArray(
        testesIaItens.rodadaId,
        rodadas.map((r) => r.id),
      ),
    )
    .orderBy(testesIaItens.ordem);
  return rodadas.map((r) => ({
    ...r,
    itens: itens.filter((i) => i.rodadaId === r.id),
  }));
}
