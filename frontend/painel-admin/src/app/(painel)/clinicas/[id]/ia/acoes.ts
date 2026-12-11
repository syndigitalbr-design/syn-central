"use server";

import type { RespostaSimulacao } from "@/lib/simulador";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { conferirEdicao } from "@/lib/edicao";
import { exigirEscrita } from "@/lib/auth/sessao";
import {
  alternarIa,
  definirModo,
  MODOS_DO_PAINEL,
  type ModoResposta,
  salvarIa,
} from "@/lib/ia";

export async function acaoSalvarIa(
  id: string,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(
    "Configuração da IA salva. Vale a partir da próxima mensagem.",
    async () => {
      await conferirEdicao(await db(), admin.id, id, ["ia.salvar"], form);
      return salvarIa(await db(), admin.id, id, {
        prompt: form.has("prompt") ? String(form.get("prompt")) : undefined,
        modelo: String(form.get("modelo") ?? ""),
        limiteDolares: String(form.get("limiteDolares") ?? ""),
      });
    },
  );
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

export async function acaoAlternarIa(
  id: string,
  ligar: boolean,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(ligar ? "IA ligada." : "IA desligada.", async () =>
    alternarIa(await db(), admin.id, id, ligar),
  );
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

const OK_MODO: Record<ModoResposta, string> = {
  desligado:
    "Atendimento desligado. As mensagens continuam sendo gravadas e aparecem em Conversas.",
  teste:
    "Modo teste ligado. O cliente responde com a mensagem de teste, sem IA.",
  ia: "IA ligada. Ela responde sozinha no WhatsApp.",
};

export async function acaoDefinirModo(
  id: string,
  modo: ModoResposta,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(OK_MODO[modo] ?? "Modo trocado.", async () => {
    if (!(MODOS_DO_PAINEL as readonly string[]).includes(modo))
      throw new Error("O modo Teste saiu do painel. Use Desligado ou IA.");
    return definirModo(await db(), admin.id, id, modo);
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

// ── Simulador de prompt (item J): rascunho, publicar, descartar e simular ──
export async function acaoPublicarPrompt(
  id: string,
  texto: string,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { publicarPrompt } = await import("@/lib/prompt-versoes");
  const r = await tentar(
    "Publicado. Vale a partir da próxima mensagem do WhatsApp.",
    async () => publicarPrompt(await db(), admin.id, id, texto),
  );
  revalidatePath(`/clinicas/${id}`, "layout");
  // 10/12/2026: depois de publicar, a IA confere o prompt com a Agenda e a base (não atrasa o Publicar)
  if (r?.ok !== undefined)
    after(async () => {
      const { conferirSincronia } = await import("@/lib/sincronia-ia");
      await conferirSincronia(await db(), admin.id, id).catch((e) => console.error("[sincronia]", e));
    });
  return r;
}

/** "Conferir de novo": a IA compara o prompt publicado com a Agenda e a base. */
export async function acaoConferirSincronia(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar("", async () => {
    const { conferirSincronia } = await import("@/lib/sincronia-ia");
    const s = await conferirSincronia(await db(), admin.id, id);
    if (s.erro) throw new Error(s.erro);
    return s;
  });
  if (r?.ok !== undefined) r.ok = "Conferido.";
  revalidatePath(`/clinicas/${id}/ia`);
  return r;
}

/** "Usar o do prompt" / "Manter como está": o sistema aplica na Agenda (com Auditoria). */
export async function acaoResolverAjuste(id: string, ajusteId: string, aplicar: boolean, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirEscrita();
  const r = await tentar(aplicar ? "Pronto: a Agenda ficou igual ao prompt." : "Ok, fica como está.", async () => {
    const { resolverAjuste } = await import("@/lib/sincronia-ia");
    await resolverAjuste(await db(), admin.id, id, ajusteId, aplicar);
  });
  revalidatePath(`/clinicas/${id}`, "layout");
  return r;
}

export async function acaoDescartarRascunho(id: string): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { descartarRascunho } = await import("@/lib/prompt-versoes");
  const r = await tentar("Rascunho descartado.", async () =>
    descartarRascunho(await db(), admin.id, id),
  );
  revalidatePath(`/clinicas/${id}/ia`);
  return r;
}

/** Simula uma resposta (não envia no WhatsApp, não grava conversa). Gasta IA: só quem pode mudar. */
/** Rascunho salvo sozinho enquanto alguém digita (sem Auditoria a cada letra); aparece ao vivo para todos. */
export async function acaoAutosalvarRascunho(
  id: string,
  texto: string,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { autosalvarRascunho } = await import("@/lib/prompt-versoes");
  return tentar("", async () =>
    autosalvarRascunho(await db(), admin.id, id, texto),
  );
}

/**
 * Conversa de teste (gasta tokens de verdade, não vai para o WhatsApp). A conversa é uma só por
 * cliente, guardada no servidor: todos na tela veem a pergunta, o "digitando" e a resposta.
 * 03/12/2026: segue o MESMO ritmo do WhatsApp (tempo de resposta, juntar mensagens seguidas, modo
 * humanizado com partes). A mensagem entra na hora e a resposta sai em segundo plano
 * (src/lib/teste-ia.ts): dá para mandar várias seguidas, como um contato de verdade.
 */
export async function acaoSimular(
  id: string,
  pedido: {
    mensagem: string;
    prompt: string;
    versaoPrompt: "rascunho" | "publicado";
  },
): Promise<RespostaSimulacao> {
  const admin = await exigirEscrita();
  const msg = pedido.mensagem.trim();
  if (!msg) return { ok: false, erro: "Escreva uma mensagem." };
  const c = await import("@/lib/conversa-teste");
  const { avisarTelaMudou } = await import("@/lib/ao-vivo");
  const { simular } = await import("@/lib/simulador");
  const { responderTeste } = await import("@/lib/teste-ia");
  const quem = admin.nome.trim().split(/\s+/)[0];
  c.adicionarFala(id, {
    de: "cliente",
    texto: msg,
    em: new Date().toISOString(),
    quem,
  });
  const rodada = c.novaRodada(id);
  avisarTelaMudou();
  const banco = await db();
  void responderTeste(
    banco,
    id,
    rodada,
    { prompt: pedido.prompt, versaoPrompt: pedido.versaoPrompt, quem },
    {
      esperar: (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms))),
      agora: () => new Date(),
      avisar: avisarTelaMudou,
      simular,
    },
  ).catch((e) => {
    console.error("[teste da IA]", e instanceof Error ? e.message : e);
    c.marcarSituacao(id, null);
    c.liberar(id);
    avisarTelaMudou();
  });
  return {
    ok: true,
    resposta: "",
    modelo: "",
    custoUsd: null,
    tokensEntrada: 0,
    tokensSaida: 0,
  };
}

/** Recomeçar a conversa de teste (para todos). */
export async function acaoRecomecarTeste(id: string): Promise<void> {
  await exigirEscrita();
  const { recomecarConversaTeste } = await import("@/lib/conversa-teste");
  const { avisarTelaMudou } = await import("@/lib/ao-vivo");
  recomecarConversaTeste(id);
  avisarTelaMudou();
  revalidatePath(`/clinicas/${id}/ia`);
}

export async function acaoSalvarEspera(
  id: string,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarEspera } = await import("@/lib/ia");
  const r = await tentar(
    "Tempo salvo. Vale a partir da próxima mensagem.",
    async () =>
      salvarEspera(
        await db(),
        admin.id,
        id,
        String(form.get("segundos") ?? ""),
      ),
  );
  revalidatePath(`/clinicas/${id}/ia`);
  return r;
}

export async function acaoSalvarNumerosIa(
  id: string,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarNumerosIa } = await import("@/lib/ia");
  let n = 0;
  const r = await tentar("", async () => {
    n = await salvarNumerosIa(
      await db(),
      admin.id,
      id,
      String(form.get("numeros") ?? ""),
    );
  });
  revalidatePath(`/clinicas/${id}/ia`);
  if (r?.erro) return r;
  return {
    ok: n
      ? `Pronto: a IA responde só ${n === 1 ? "este número" : `estes ${n} números`}.`
      : "Pronto: a IA responde todo mundo.",
  };
}

export async function acaoComportamentoCliente(
  id: string,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { definirComportamentoCliente } = await import("@/lib/ia-contexto");
  const padrao = form.get("modo") !== "escolher";
  const r = await tentar(
    padrao
      ? "Pronto: este cliente usa o comportamento padrão."
      : "Comportamento salvo. Vale a partir da próxima resposta.",
    async () =>
      definirComportamentoCliente(
        await db(),
        admin.id,
        id,
        padrao
          ? null
          : // nicho de várias opções = caixinhas "ids"; de uma opção só = bolinhas "uma:<nicho>" (vazio = nenhuma)
            [...form].flatMap(([campo, v]) =>
              (campo === "ids" || campo.startsWith("uma:")) && v
                ? [String(v)]
                : [],
            ),
      ),
  );
  revalidatePath(`/clinicas/${id}/ia`);
  return r;
}

/** Ritmo das respostas: modo padrão (tempo total) ou realista humanizado (todos os ajustes). */
export async function acaoSalvarRitmo(
  id: string,
  _: Resultado,
  f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { salvarRitmo } = await import("@/lib/ia");
  const n = (k: string) => Number(String(f.get(k) ?? "").replace(",", "."));
  const andamento = (p: string) => ({
    juntarSeg: n(`${p}_juntar`),
    silencioSeg: n(`${p}_silencio`),
    letrasPorSeg: n(`${p}_letras`),
    maxDigitandoSeg: n(`${p}_max`),
  });
  const r = await tentar(
    "Ritmo salvo. Vale a partir da próxima resposta.",
    async () =>
      salvarRitmo(await db(), admin.id, id, {
        modo: String(f.get("modo") ?? ""),
        segundos: String(f.get("segundos") ?? ""),
        ritmo: {
          janelaRapida: { de: n("janela_de"), ate: n("janela_ate") },
          normal: andamento("n"),
          rapido: andamento("r"),
          pausaEntrePartesSeg: n("pausa"),
          maxPartes: n("partes"),
        },
      }),
  );
  revalidatePath(`/clinicas/${id}/ia`);
  return r;
}

/** A IA ouve áudio (transcreve e responde): liga ou desliga. */
export async function acaoAudio(
  id: string,
  ligar: boolean,
  _: Resultado,
  _f: FormData,
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { definirAudio } = await import("@/lib/audio-ia");
  const r = await tentar(
    ligar
      ? "Pronto: a IA ouve os áudios deste cliente."
      : "Pronto: a IA não ouve mais áudio.",
    async () => definirAudio(await db(), admin.id, id, ligar),
  );
  revalidatePath(`/clinicas/${id}/ia`);
  return r;
}

/** Testes da IA (03/12/2026): roda as mensagens escolhidas na IA de verdade, em segundo plano. */
export async function acaoRodarTestes(
  id: string,
  escolhidas: { categoria: string; mensagem: string }[],
) {
  const admin = await exigirEscrita();
  const { comecarRodada } = await import("@/lib/bateria-ia");
  const { avisarTelaMudou } = await import("@/lib/ao-vivo");
  const r = await comecarRodada(await db(), id, admin.id, escolhidas, {
    avisar: avisarTelaMudou,
  });
  avisarTelaMudou();
  revalidatePath(`/clinicas/${id}/ia`);
  return r;
}

/** Aprovar / reprovar uma resposta do teste (e a nota). */
export async function acaoAvaliarTeste(
  id: string,
  itemId: string,
  d: { avaliacao?: "aprovada" | "reprovada" | null; nota?: string },
): Promise<Resultado> {
  const admin = await exigirEscrita();
  const { avaliarTeste } = await import("@/lib/bateria-ia");
  const r = await tentar("Avaliação salva.", async () =>
    avaliarTeste(await db(), admin.id, id, itemId, d),
  );
  const { avisarTelaMudou } = await import("@/lib/ao-vivo");
  avisarTelaMudou();
  revalidatePath(`/clinicas/${id}/ia`);
  return r;
}

// ── Quem a IA responde: grupos e contatos pessoais (09/12/2026) ──
const erroQuem = (e: unknown) => (e instanceof Error ? e.message : "Não deu para salvar agora. Tente de novo.");

export async function acaoOndeResponde(id: string, onde: string): Promise<string | null> {
  const admin = await exigirEscrita();
  try {
    const { definirOnde } = await import("@/lib/quem-responde");
    await definirOnde(await db(), admin.id, id, onde);
    revalidatePath(`/clinicas/${id}/ia`);
    return null;
  } catch (e) {
    return erroQuem(e);
  }
}

export async function acaoAlternarGrupo(id: string, grupoId: string, ligar: boolean): Promise<string | null> {
  const admin = await exigirEscrita();
  try {
    const { alternarGrupo } = await import("@/lib/quem-responde");
    await alternarGrupo(await db(), admin.id, id, grupoId, ligar);
    revalidatePath(`/clinicas/${id}/ia`);
    return null;
  } catch (e) {
    return erroQuem(e);
  }
}

export async function acaoContatoPessoal(id: string, numero: string, bloquear: boolean): Promise<string | null> {
  const admin = await exigirEscrita();
  try {
    const { ignorarNumero } = await import("@/lib/quem-responde");
    await ignorarNumero(await db(), admin.id, id, numero, bloquear);
    revalidatePath(`/clinicas/${id}/ia`);
    revalidatePath(`/clinicas/${id}/regras`);
    return null;
  } catch (e) {
    return erroQuem(e);
  }
}
