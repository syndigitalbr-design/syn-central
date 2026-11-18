export type Servico = { nome: string; url: string; descricao?: string; /** Página para abrir no navegador. */ site?: string };
export type SaudeServico = Servico & { ok: boolean; ms: number; detalhe: string };

/** Endereços da SYN (públicos, sem segredo). */
export const SERVICOS_SYN: Servico[] = [
  { nome: "Painel", url: "https://admin.syngroup.online/api/saude", descricao: "Esta central.", site: "https://admin.syngroup.online" },
  { nome: "n8n", url: "https://n8n.syngroup.online/healthz", descricao: "Roda os fluxos de atendimento.", site: "https://n8n.syngroup.online" },
  { nome: "Evolution", url: "https://evolution.syngroup.online/", descricao: "Liga o sistema ao WhatsApp.", site: "https://evolution.syngroup.online/manager" },
  { nome: "Webhook", url: "https://webhook.syngroup.online/", descricao: "Recebe as mensagens que chegam." },
  { nome: "Easypanel", url: "https://painel.syngroup.online/", descricao: "Gerencia o servidor.", site: "https://painel.syngroup.online" },
];

/**
 * Testa se cada serviço responde. Qualquer resposta abaixo de 500 conta como "no ar"
 * (alguns endereços respondem 404 na raiz, mas estão funcionando).
 */
export async function checarServicos(
  servicos: Servico[],
  opcoes: { fetch?: typeof fetch; timeoutMs?: number } = {},
): Promise<SaudeServico[]> {
  const buscar = opcoes.fetch ?? fetch;
  return Promise.all(
    servicos.map(async (s) => {
      const inicio = performance.now();
      try {
        const r = await buscar(s.url, {
          method: "GET",
          redirect: "manual",
          cache: "no-store",
          signal: AbortSignal.timeout(opcoes.timeoutMs ?? 5_000),
        });
        const ms = Math.round(performance.now() - inicio);
        const ok = r.status < 500;
        return { ...s, ok, ms, detalhe: ok ? "Respondendo" : `Erro ${r.status}` };
      } catch (e) {
        const ms = Math.round(performance.now() - inicio);
        const demorou = e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError");
        return { ...s, ok: false, ms, detalhe: demorou ? "Lento: demorou demais" : "Fora do ar" };
      }
    }),
  );
}
