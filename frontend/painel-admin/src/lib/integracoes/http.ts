/** Serviço externo fora do ar, lento ou com erro interno. A mensagem é segura para mostrar na tela. */
export class IntegracaoIndisponivel extends Error {
  constructor(servico: string, detalhe: string) {
    super(`${servico} indisponível: ${detalhe}. Tente de novo em instantes.`);
    this.name = "IntegracaoIndisponivel";
  }
}

/**
 * Chamada HTTP do servidor para um serviço externo, com limite de tempo.
 * Erros de rede, demora e 5xx viram IntegracaoIndisponivel (sem expor URL nem chave).
 */
export async function chamarServico(
  servico: string,
  url: string,
  opcoes: {
    metodo?: string;
    cabecalhos?: Record<string, string>;
    corpo?: unknown;
    fetch?: typeof fetch;
    timeoutMs?: number;
  } = {},
): Promise<{ status: number; dados: Record<string, unknown> }> {
  let r: Response;
  try {
    r = await (opcoes.fetch ?? fetch)(url, {
      method: opcoes.metodo ?? "GET",
      headers: { "content-type": "application/json", ...opcoes.cabecalhos },
      body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
      signal: AbortSignal.timeout(opcoes.timeoutMs ?? 10_000),
      cache: "no-store",
    });
  } catch (e) {
    const demorou =
      e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new IntegracaoIndisponivel(servico, demorou ? "demorou demais para responder" : "sem conexão");
  }
  if (r.status >= 500) throw new IntegracaoIndisponivel(servico, `erro ${r.status}`);
  const dados = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: r.status, dados };
}
