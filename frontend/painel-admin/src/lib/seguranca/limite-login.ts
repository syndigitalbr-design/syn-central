/**
 * LIMITE DE TENTATIVAS DE LOGIN (AUDITORIA 27/11/2026). Vale para o admin e para o painel do cliente.
 *
 * O bloqueio por conta (5 erros = 15 min, em servico.ts e cliente/auth.ts) não basta sozinho:
 *  - quem tenta muitos e-mails diferentes nunca bate o limite de uma conta só → limite por IP;
 *  - cada conferência de senha usa ~32 MB de memória (scrypt) → no máximo 4 ao mesmo tempo, para
 *    uma enxurrada de tentativas não derrubar o servidor.
 * Fica na memória do processo (o painel roda numa máquina só); reiniciar zera, o que não faz mal.
 */
export const JANELA_MS = 15 * 60_000;
export const MAX_POR_IP = 20;
export const MAX_SIMULTANEOS = 4;

type Estado = { tentativas: Map<string, number[]>; emAndamento: number };
const global_ = globalThis as unknown as { __synLimiteLogin?: Estado };
const estado = (): Estado => (global_.__synLimiteLogin ??= { tentativas: new Map<string, number[]>(), emAndamento: 0 });

/** Só para os testes: começa do zero. */
export function zerarLimiteLogin() {
  global_.__synLimiteLogin = { tentativas: new Map(), emAndamento: 0 };
}

/** IP de quem pede. Atrás da Cloudflare, `cf-connecting-ip` é o certo (a Cloudflare escreve por cima). */
export function ipDe(h: Headers): string {
  return (
    h.get("cf-connecting-ip")?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0].trim() ||
    h.get("x-real-ip")?.trim() ||
    "desconhecido"
  );
}

export type RecusaLogin = "muitas_tentativas" | "ocupado";

export const MSG_RECUSA_LOGIN: Record<RecusaLogin, string> = {
  muitas_tentativas: "Muitas tentativas de entrar a partir deste aparelho. Espere 15 minutos e tente de novo.",
  ocupado: "Muitas pessoas entrando agora. Tente de novo em alguns segundos.",
};

/** Roda o login só se este IP não passou do limite e se há vaga para conferir a senha agora. */
export async function comLimiteDeLogin<T>(
  ip: string,
  entrar: () => Promise<T>,
  agora = Date.now(),
): Promise<{ ok: true; valor: T } | { ok: false; motivo: RecusaLogin }> {
  const e = estado();
  const recentes = (e.tentativas.get(ip) ?? []).filter((t) => agora - t < JANELA_MS);
  if (recentes.length >= MAX_POR_IP) {
    e.tentativas.set(ip, recentes);
    return { ok: false, motivo: "muitas_tentativas" };
  }
  if (e.emAndamento >= MAX_SIMULTANEOS) return { ok: false, motivo: "ocupado" };
  recentes.push(agora);
  e.tentativas.set(ip, recentes);
  // de vez em quando, esquece os IPs que não tentam há mais de 15 min
  if (e.tentativas.size > 5_000) {
    for (const [k, v] of e.tentativas) if (!v.some((t) => agora - t < JANELA_MS)) e.tentativas.delete(k);
  }
  e.emAndamento++;
  try {
    return { ok: true, valor: await entrar() };
  } finally {
    e.emAndamento--;
  }
}
