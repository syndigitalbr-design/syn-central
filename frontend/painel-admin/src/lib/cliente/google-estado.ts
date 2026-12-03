import { randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Proteção da volta do Google no painel do cliente (03/12/2026). Antes de mandar o cliente ao
 * Google, guardamos num cookie (só o servidor lê, vale 10 min) um código aleatório amarrado à
 * clínica da sessão. Na volta, o Google devolve o mesmo código: só aceitamos se bater com o cookie
 * E se for da clínica de quem está logado agora. Assim, ninguém grava o Google dele em outro cliente.
 */
export const COOKIE_ESTADO_CLIENTE = "syn_google_estado_cliente";
export const CAMINHO_COOKIE_ESTADO = "/api/portal/google";
const ERRO = "A conexão demorou ou veio de outra aba. Tente de novo.";

export function novoEstadoCliente(clinicaId: string): string {
  return `${clinicaId}.${randomBytes(24).toString("hex")}`;
}

/** null = tudo certo; senão, a mensagem para mostrar ao cliente. */
export function conferirEstadoCliente(
  esperado: string | undefined,
  recebido: string | null,
  clinicaIdDaSessao: string,
): string | null {
  if (!esperado || !recebido || !esperado.startsWith(`${clinicaIdDaSessao}.`)) return ERRO;
  const a = Buffer.from(esperado);
  const b = Buffer.from(recebido);
  return a.length === b.length && timingSafeEqual(a, b) ? null : ERRO;
}
