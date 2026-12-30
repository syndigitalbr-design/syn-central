import { ligarAvisosAgora, umaPorVez } from "./avisos-agora";
import type { DepsAtendente } from "./ia-atendente";

/**
 * Liga o atendente de IA: uma rodada a cada 2 s, nunca duas ao mesmo tempo. Começa sozinho
 * quando o painel sobe (src/instrumentation.ts), SÓ em produção: no PC (next dev) fica parado, para
 * uma cópia local do banco nunca responder WhatsApp de verdade (ligar no PC: IA_ATENDENTE=ligado).
 * Desligar em produção sem novo deploy: variável de ambiente IA_ATENDENTE=desligado no Easypanel.
 */
export const INTERVALO_MS = 2_000;
/** De quanto em quanto tempo confere se as instâncias mandam as mensagens para o painel. */
const ENTRADA_MS = 10 * 60_000;

const global_ = globalThis as unknown as { __synAtendente?: NodeJS.Timeout; __synEntrada?: NodeJS.Timeout; __synSaude?: SaudeAtendente };

/** Como o atendente está (05/12/2026): vai no /api/saude, para saber na hora se a fila parou. */
export type SaudeAtendente = {
  ligado: boolean;
  ultimaRodadaOk: number | null;
  ultimoErro: string | null;
  erroEm: number | null;
  entrada: string | null;
  /** A última chamada do WhatsApp (webhook) e o que o painel fez com ela ("gravada", "ignorado: …"). */
  webhookEm: number | null;
  webhookFeito: string | null;
  /** A última mensagem que a IA pulou e por quê. */
  puloEm: number | null;
  puloMotivo: string | null;
};
const VAZIA: SaudeAtendente = { ligado: false, ultimaRodadaOk: null, ultimoErro: null, erroEm: null, entrada: null, webhookEm: null, webhookFeito: null, puloEm: null, puloMotivo: null };
export function saudeAtendente(): SaudeAtendente {
  return global_.__synSaude ?? VAZIA;
}
const saude = () => (global_.__synSaude ??= { ...VAZIA });
/** O webhook do WhatsApp chegou: anota o que foi feito (sem texto da mensagem nem número). */
export function anotarWebhook(feito: string) {
  saude().webhookEm = Date.now();
  saude().webhookFeito = feito.slice(0, 160);
}
/** A IA pulou uma mensagem: anota o motivo. */
export function anotarPulo(motivo: string) {
  saude().puloEm = Date.now();
  saude().puloMotivo = motivo.slice(0, 160);
}
/** Uma rodada travada há mais que isto libera a fila (a "pega" no banco impede responder duas vezes). */
const TRAVADA_MS = 3 * 60_000;

/**
 * Entrada direta do WhatsApp (src/lib/whatsapp-entrada.ts): 20 s depois de ligar (o painel já
 * está ouvindo) e de 10 em 10 min, confere se o painel se alcança pela rede interna e aponta as
 * instâncias para ele. Só em produção. Desligar: WHATSAPP_ENTRADA=n8n no Easypanel.
 */
function iniciarEntrada() {
  if (global_.__synEntrada || process.env.NODE_ENV !== "production" || process.env.WHATSAPP_ENTRADA === "n8n") return;
  const rodar = async () => {
    try {
      const { db } = await import("@/db");
      const { evolution } = await import("./integracoes/evolution");
      const { prepararEntrada, WF02_PADRAO } = await import("./whatsapp-entrada");
      const { n8n } = await import("./integracoes/n8n");
      const desligarMotor = async () => (await n8n()).desativarFluxo(process.env.N8N_WF02_ID || WF02_PADRAO);
      const r = await prepararEntrada(await db(), await evolution(), fetch, desligarMotor);
      console.log("[entrada whatsapp]", r.detalhe);
      saude().entrada = `ok: ${String(r.detalhe).slice(0, 160)}`;
    } catch (e) {
      console.error("[entrada whatsapp]", e instanceof Error ? e.message : e);
      saude().entrada = `erro: ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}`;
    }
  };
  setTimeout(rodar, 20_000).unref?.();
  global_.__synEntrada = setInterval(rodar, ENTRADA_MS);
  global_.__synEntrada.unref?.();
  // avisos do atendimento nos grupos (29/11/2026): a cada 30 s e, desde 23/12/2026, na hora em que uma
  // reserva é gravada (avisos-agora.ts)
  const conferirAvisos = umaPorVez(async () => {
    const { db } = await import("@/db");
    const { depsAvisos } = await import("./avisos-grupo-deps");
    const { rodarAvisos } = await import("./avisos-grupo");
    const banco = await db();
    await rodarAvisos(banco, await depsAvisos(banco));
  });
  ligarAvisosAgora(conferirAvisos);
  // uma vez só (30/12/2026): atende o pedido que o grupo fez antes de a função existir (reservas-novidade-mudar.ts)
  const novidade = async (tentativas: number) => {
    let feito = false;
    try {
      const { db } = await import("@/db");
      const { depsAvisos } = await import("./avisos-grupo-deps");
      const { atenderPedidoPerdido } = await import("./reservas-novidade-mudar");
      const banco = await db();
      feito = await atenderPedidoPerdido(banco, (await depsAvisos(banco)).enviar);
    } catch (e) {
      console.error("[novidade: mudar reserva]", e instanceof Error ? e.message : e);
    }
    if (!feito && tentativas > 1) setTimeout(() => void novidade(tentativas - 1), 60_000).unref?.();
  };
  setTimeout(() => void novidade(10), 30_000).unref?.();
  // fim do teste grátis (30/12/2026): avisa nos grupos de reserva de hora em hora e desliga a IA no fim
  const fimDosTestes = umaPorVez(async () => {
    const { db } = await import("@/db");
    const { depsAvisos } = await import("./avisos-grupo-deps");
    const { rodarFimDosTestes } = await import("./teste-gratis-fim");
    const banco = await db();
    await rodarFimDosTestes(banco, (await depsAvisos(banco)).enviar);
  });
  setInterval(fimDosTestes, 30_000).unref?.();
  const avisos = setInterval(conferirAvisos, 30_000);
  avisos.unref?.();
  // fotos de perfil dos contatos (Conversas), de minuto em minuto
  const fotos = setInterval(async () => {
    try {
      const { db } = await import("@/db");
      const { evolution } = await import("./integracoes/evolution");
      const { atualizarFotosContatos } = await import("./fotos-contatos");
      await atualizarFotosContatos(await db(), await evolution());
    } catch (e) {
      console.error("[fotos contatos]", e instanceof Error ? e.message : e);
    }
  }, 60_000);
  fotos.unref?.();
  // gastos da API oficial (03/12/2026, etapa 6): copia da Meta de hora em hora (sem token, não faz nada)
  const gastos = setInterval(async () => {
    try {
      const { db } = await import("@/db");
      const { sincronizarGastosMeta } = await import("./whatsapp/meta-gastos");
      await sincronizarGastosMeta(await db());
    } catch (e) {
      console.error("[gastos meta]", e instanceof Error ? e.message : e);
    }
  }, 10 * 60_000);
  gastos.unref?.();
  // catálogos vencidos (28/12/2026): a IA já não manda depois da data; aqui o PDF e o link são apagados
  const catalogos = setInterval(async () => {
    try {
      const { db } = await import("@/db");
      const { apagarVencidos } = await import("./catalogos");
      await apagarVencidos(await db());
    } catch (e) {
      console.error("[catálogos vencidos]", e instanceof Error ? e.message : e);
    }
  }, 10 * 60_000);
  catalogos.unref?.();
  // horas de reunião (23/12/2026): de 30 em 30 s vê no Google Meet quem da equipe entrou e saiu
  let contandoReunioes = false;
  const reunioes = setInterval(async () => {
    if (contandoReunioes) return;
    contandoReunioes = true;
    try {
      const { db } = await import("@/db");
      const { contarReunioesMeet } = await import("./reunioes-meet");
      const { avisarTelaMudou } = await import("./ao-vivo");
      await contarReunioesMeet(await db(), new Date(), avisarTelaMudou);
    } catch (e) {
      console.error("[horas do Meet]", e instanceof Error ? e.message : e);
    } finally {
      contandoReunioes = false;
    }
  }, 30_000);
  reunioes.unref?.();
}

export async function iniciarAtendente() {
  iniciarEntrada();
  const env = process.env.IA_ATENDENTE;
  if (global_.__synAtendente || env === "desligado") return;
  if (process.env.NODE_ENV !== "production" && env !== "ligado") return;
  const { db } = await import("@/db");
  const { rodarAtendente } = await import("./ia-atendente");
  const { rodarFollowups } = await import("./ia-followup");
  const { evolution } = await import("./integracoes/evolution");
  const { lerChave } = await import("./integracoes/chaves");
  const { criarClienteIa } = await import("./simulador");
  const deps: DepsAtendente = {
    evo: evolution,
    claude: criarClienteIa,
    chave: (banco) => lerChave(banco, "ANTHROPIC_API_KEY"),
    agora: () => new Date(),
    // o carteiro manda as partes no relógio dele (abaixo): a rodada só agenda e nunca fica presa num "digitando"
    carteiroSeparado: true,
  };
  // CARTEIRO DA IA (02/12/2026): de 1 em 1 s manda as partes vencidas da fila, cada conversa no seu ritmo
  const { rodarCarteiro } = await import("./carteiro-ia");
  let carteiroRodando = false;
  const carteiro = setInterval(async () => {
    if (carteiroRodando) return;
    carteiroRodando = true;
    try {
      await rodarCarteiro(await db(), deps);
    } catch (e) {
      console.error("[carteiro da IA]", e instanceof Error ? e.message : e);
    } finally {
      carteiroRodando = false;
    }
  }, 1_000);
  carteiro.unref?.();
  let rodando = false;
  let comecouEm = 0;
  saude().ligado = true;
  // follow-up com IA (25/11/2026): olha as conversas paradas no máximo uma vez por minuto
  let ultimoFollowup = 0;
  // agenda integrada ao Google (25/11/2026): leva o que mudou para o Google da SYN a cada 2 min
  let ultimaAgenda = 0;
  global_.__synAtendente = setInterval(async () => {
    // rodada travada (Google, IA ou WhatsApp sem responder): libera a fila em vez de parar todo mundo
    if (rodando && Date.now() - comecouEm < TRAVADA_MS) return;
    if (rodando) {
      console.error("[atendente de IA] rodada travada há mais de 3 min: liberando a fila");
      saude().ultimoErro = "rodada travada há mais de 3 min (liberada)";
      saude().erroEm = Date.now();
    }
    rodando = true;
    comecouEm = Date.now();
    try {
      await rodarAtendente(await db(), deps);
      saude().ultimaRodadaOk = Date.now();
      if (Date.now() - ultimoFollowup >= 60_000) {
        ultimoFollowup = Date.now();
        await rodarFollowups(await db(), deps);
      }
      if (Date.now() - ultimaAgenda >= 120_000) {
        ultimaAgenda = Date.now();
        const { sincronizarSemErro } = await import("./crm-google");
        await sincronizarSemErro(await db());
      }
    } catch (e) {
      console.error("[atendente de IA]", e instanceof Error ? e.message : e);
      saude().ultimoErro = (e instanceof Error ? e.message : String(e)).slice(0, 200);
      saude().erroEm = Date.now();
    } finally {
      rodando = false;
    }
  }, INTERVALO_MS);
  global_.__synAtendente.unref?.();
  console.log("[atendente de IA] ligado: responde no WhatsApp quem está no modo IA");
}
