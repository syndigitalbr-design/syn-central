import type { DepsAtendente } from "./ia-atendente";

/**
 * Liga o atendente de IA: uma rodada a cada 3 s, nunca duas ao mesmo tempo. Começa sozinho
 * quando o painel sobe (src/instrumentation.ts), SÓ em produção: no PC (next dev) fica parado, para
 * uma cópia local do banco nunca responder WhatsApp de verdade (ligar no PC: IA_ATENDENTE=ligado).
 * Desligar em produção sem novo deploy: variável de ambiente IA_ATENDENTE=desligado no Easypanel.
 */
export const INTERVALO_MS = 3_000;

const global_ = globalThis as unknown as { __synAtendente?: NodeJS.Timeout };

export async function iniciarAtendente() {
  const env = process.env.IA_ATENDENTE;
  if (global_.__synAtendente || env === "desligado") return;
  if (process.env.NODE_ENV !== "production" && env !== "ligado") return;
  const { db } = await import("@/db");
  const { rodarAtendente } = await import("./ia-atendente");
  const { evolution } = await import("./integracoes/evolution");
  const { lerChave } = await import("./integracoes/chaves");
  const { criarClienteIa } = await import("./simulador");
  const deps: DepsAtendente = {
    evo: evolution,
    claude: criarClienteIa,
    chave: (banco) => lerChave(banco, "ANTHROPIC_API_KEY"),
    agora: () => new Date(),
  };
  let rodando = false;
  global_.__synAtendente = setInterval(async () => {
    if (rodando) return;
    rodando = true;
    try {
      await rodarAtendente(await db(), deps);
    } catch (e) {
      console.error("[atendente de IA]", e instanceof Error ? e.message : e);
    } finally {
      rodando = false;
    }
  }, INTERVALO_MS);
  global_.__synAtendente.unref?.();
  console.log("[atendente de IA] ligado: responde no WhatsApp quem está no modo IA");
}
