import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa } from "@/db/schema";
import * as conversa from "./conversa-teste";
import { avisoForaDoHorarioNoTeste } from "./regras";
import {
  contatoRapido,
  lerRitmo,
  planoPadrao,
  planoRealista,
  type ParteAgendada,
} from "./ritmo-ia";
import type {
  FalaSimulada,
  PedidoSimulacao,
  RespostaSimulacao,
} from "./simulador";

/**
 * TESTE DA IA COM O RITMO DO WHATSAPP (03/12/2026, pedido do Matheus: "o que eu mudar para o
 * WhatsApp também vale no teste, até o comportamento"). A montagem do pedido já era a mesma
 * (comportamento, base, agenda, prompt: ver simulador.ts). Agora os tempos também:
 * 1. espera o contato parar de mandar (junta as mensagens picadas), igual ao WhatsApp;
 * 2. a IA pensa;
 * 3. "digitando…" e cada parte chega no tempo dela (modo padrão = tempo total escolhido; modo
 *    humanizado = silêncio, digitação pelo tamanho e pausa entre as partes, normal ou rápido).
 * Roda no servidor, em segundo plano: quem está na tela acompanha ao vivo.
 */
const n = (v: number) => v.toLocaleString("pt-BR");
/** Dólares de tokens: valores pequenos com mais casas ("US$ 0,00004"), maiores com 4. */
export const dolar = (v: number) =>
  `US$ ${v === 0 ? "0" : v.toFixed(v >= 0.01 ? 4 : 5).replace(".", ",")}`;

type Detalhe = { regras: number; conversa: number; mensagem: number; ferramentas: number; doCache: number };
type Partes = { regras: number; conversa: number; mensagem: number; ferramentas: number; resposta: number };

/**
 * O QUE ESTA RESPOSTA GASTOU, DA MENSAGEM DO CONTATO ATÉ A RESPOSTA DA IA (11/12/2026, pedido do
 * Matheus): o total em dólares e em tokens, e uma linha por parte (tokens e dólares de cada uma).
 */
export function textoGasto(r: {
  custoUsd: number | null;
  tokensEntrada: number;
  tokensSaida: number;
  entradaDetalhe?: Detalhe;
  custoPartes?: Partes;
}) {
  const d = r.entradaDetalhe;
  const c = r.custoPartes;
  const us = (v: number | undefined) => (v === undefined ? "" : ` · ${dolar(v)}`);
  const linhas = [
    `💵 Esta resposta custou ${r.custoUsd !== null ? dolar(r.custoUsd) : "(preço do modelo desconhecido)"} · ${n(r.tokensEntrada + r.tokensSaida)} tokens (da sua mensagem até a resposta da IA)`,
  ];
  if (d) {
    linhas.push(
      `• Sua mensagem: ≈ ${n(d.mensagem)} tokens${us(c?.mensagem)}`,
      `• Conversa até aqui: ≈ ${n(d.conversa)} tokens${us(c?.conversa)}`,
      `• Regras e prompt: ≈ ${n(d.regras)} tokens${us(c?.regras)}${d.doCache ? ` (${n(d.doCache)} do cache, mais barato)` : " (sem cache)"}`,
    );
    if (d.ferramentas) linhas.push(`• Agenda (ferramentas): ${n(d.ferramentas)} tokens${us(c?.ferramentas)}`);
  } else {
    linhas.push(`• Lidos: ${n(r.tokensEntrada)} tokens`);
  }
  linhas.push(`• Resposta da IA (escrita): ${n(r.tokensSaida)} tokens${us(c?.resposta)}`);
  return linhas.join("\n");
}

export type ConfigTeste = {
  espera: number;
  ritmoModo: "padrao" | "realista";
  ritmo: unknown;
};

/** Quanto esperar o contato parar de mandar e como agendar as partes (o mesmo cálculo do WhatsApp). */
export function ritmoDoTeste(
  ia: ConfigTeste,
  historico: FalaSimulada[],
  primeiraPendente: Date,
) {
  const cfg = lerRitmo(ia.ritmo);
  if (ia.ritmoModo !== "realista") {
    return {
      juntarMs: ia.espera * 300,
      rapido: false,
      // no padrão a resposta vem numa parte só; se vier em várias (ex.: aviso do sistema), cada uma sai
      // com o seu "digitando", igual ao WhatsApp
      plano: (
        partes: string[],
        ultimaDoContato: Date,
        agora: Date,
      ): ParteAgendada[] =>
        partes.length > 1
          ? planoRealista(partes, cfg.normal, cfg.pausaEntrePartesSeg, ultimaDoContato, agora)
          : planoPadrao(partes.join("\n\n"), ultimaDoContato, ia.espera, agora),
    };
  }
  const ultimaDaIa = [...historico].reverse().find((f) => f.de === "ia");
  const rapido = contatoRapido(
    ultimaDaIa?.em ? new Date(ultimaDaIa.em) : null,
    primeiraPendente,
    cfg.janelaRapida,
  );
  const a = rapido ? cfg.rapido : cfg.normal;
  return {
    juntarMs: a.juntarSeg * 1000,
    rapido,
    plano: (partes: string[], ultimaDoContato: Date, agora: Date) =>
      planoRealista(partes, a, cfg.pausaEntrePartesSeg, ultimaDoContato, agora),
  };
}

export type DepsTeste = {
  esperar: (ms: number) => Promise<void>;
  agora: () => Date;
  avisar: () => void;
  simular: (
    db: Db,
    clinicaId: string,
    p: PedidoSimulacao,
  ) => Promise<RespostaSimulacao>;
  /** Testes trocam a conferência do horário (padrão: Horário da IA → "Valer também na conversa de teste"). */
  foraDoHorario?: (db: Db, clinicaId: string, agora: Date) => Promise<string | null>;
};

const OCUPADA_MAX_MS = 180_000;

export async function responderTeste(
  db: Db,
  clinicaId: string,
  rodada: number,
  pedido: {
    prompt: string;
    versaoPrompt: "rascunho" | "publicado";
    quem: string;
    /** Qual conversa de teste (10/12/2026): o painel do cliente tem a dele, separada da do admin. */
    chave?: string;
  },
  deps: DepsTeste,
) {
  const chave = pedido.chave ?? clinicaId;
  const [ia] = await db
    .select({
      espera: clinicaIa.esperaSegundos,
      ritmoModo: clinicaIa.ritmoModo,
      ritmo: clinicaIa.ritmo,
    })
    .from(clinicaIa)
    .where(eq(clinicaIa.clinicaId, clinicaId));
  if (!ia) return;

  // 1. espera o contato parar de mandar (se ele mandar outra, a rodada nova é que responde)
  const antes = conversa.pendentesDoTeste(chave);
  if (!antes.pendentes.length) return;
  const inicial = ritmoDoTeste(
    ia,
    antes.historico,
    new Date(antes.pendentes[0].em),
  );
  if (!conversa.lerConversaTeste(chave).situacao)
    conversa.marcarSituacao(chave, "esperando", null);
  deps.avisar();
  await deps.esperar(inicial.juntarMs);
  if (conversa.rodadaAtual(chave) !== rodada) return;

  // uma resposta por vez: se outra ainda está saindo, espera ela terminar
  const limite = deps.agora().getTime() + OCUPADA_MAX_MS;
  while (!conversa.ocupar(chave)) {
    if (
      deps.agora().getTime() > limite ||
      conversa.rodadaAtual(chave) !== rodada
    )
      return;
    await deps.esperar(400);
  }
  try {
    // todas as mensagens ainda sem resposta, inclusive as mandadas enquanto a IA digitava a anterior
    const { historico, pendentes } = conversa.pendentesDoTeste(chave);
    if (!pendentes.length) return;
    const ritmo = ritmoDoTeste(ia, historico, new Date(pendentes[0].em));
    const ids = pendentes.map((p) => p.id);
    const recomecaram = () => !conversa.falaExiste(chave, ids[0]);

    // 21/12/2026: "Valer também na conversa de teste" ligado em Horário da IA e agora está fora do
    // horário: a IA fica quieta, igual no WhatsApp, e a conversa mostra o porquê
    const fora = await (deps.foraDoHorario ?? avisoForaDoHorarioNoTeste)(db, clinicaId, deps.agora());
    if (fora) {
      conversa.marcarRespondidas(chave, ids);
      conversa.adicionarFala(chave, { de: "ia", texto: fora, em: deps.agora().toISOString(), sistema: true });
      return;
    }

    // 2. a IA pensa
    conversa.marcarSituacao(chave, "pensando", pedido.quem);
    deps.avisar();
    const r = await deps.simular(db, clinicaId, {
      prompt: pedido.prompt,
      versaoPrompt: pedido.versaoPrompt,
      historico,
      mensagem: pendentes.map((p) => p.texto).join("\n"),
    });
    // recomeçaram a conversa enquanto a IA pensava: a resposta não entra na conversa nova
    if (recomecaram()) return;
    // estas já têm resposta; o que chegar daqui para frente é respondido na próxima rodada
    conversa.marcarRespondidas(chave, ids);
    if (!r.ok) {
      conversa.adicionarFala(chave, {
        de: "ia",
        texto: r.erro,
        em: deps.agora().toISOString(),
        erro: true,
      });
      return;
    }

    // 3. "digitando…" e as partes no tempo de cada uma
    const partes = (r.partes?.length ? r.partes : [r.resposta]).filter(Boolean);
    const plano = ritmo.plano(
      partes,
      new Date(pendentes.at(-1)!.em),
      deps.agora(),
    );
    const aviso = [
      textoGasto(r),
      [
        pedido.versaoPrompt === "publicado" ? "prompt publicado" : "prompt escrito",
        ia.ritmoModo === "realista"
          ? `humanizado${ritmo.rapido ? " (rápido)" : ""}`
          : `tempo de resposta ${ia.espera} s`,
      ].join(" · "),
    ].join("\n");
    for (const [i, p] of plano.entries()) {
      // 11/12/2026: a pessoa escreveu de novo? O resto desta resposta ficou velho: para aqui e a próxima
      // rodada responde tudo junto (igual ao carteiro do WhatsApp)
      if (conversa.pendentesDoTeste(chave).pendentes.length) break;
      const falta = p.iniciarEm.getTime() - deps.agora().getTime();
      if (falta > 0) {
        conversa.marcarSituacao(chave, "pensando", pedido.quem);
        deps.avisar();
        await deps.esperar(falta);
      }
      conversa.marcarSituacao(chave, "digitando", pedido.quem);
      deps.avisar();
      await deps.esperar(p.digitarMs);
      if (recomecaram()) return;
      conversa.adicionarFala(chave, {
        de: "ia",
        texto: p.texto,
        em: deps.agora().toISOString(),
        ...(i === plano.length - 1 ? { aviso, ...(r.nota ? { nota: r.nota } : {}) } : {}),
      });
      deps.avisar();
    }
  } finally {
    conversa.marcarSituacao(chave, null);
    conversa.liberar(chave);
    deps.avisar();
  }
  // chegou mensagem enquanto a IA respondia e ninguém mais vai responder: responde agora (tudo junto)
  if (
    conversa.rodadaAtual(chave) === rodada &&
    conversa.pendentesDoTeste(chave).pendentes.length
  ) {
    await responderTeste(
      db,
      clinicaId,
      conversa.novaRodada(chave),
      pedido,
      deps,
    );
  }
}
