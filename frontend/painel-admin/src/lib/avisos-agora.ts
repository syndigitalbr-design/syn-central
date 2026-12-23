/**
 * AVISO NA HORA (23/12/2026, pedido do Matheus: "tá demorando pra chegar no grupo de reservas"). Os avisos
 * dos grupos saíam só na conferência de 30 em 30 s. Quem grava algo urgente (reserva nova, mudada,
 * cancelada, mesa grande) chama `pedirAvisosAgora()` e a conferência roda na mesma hora. A de 30 s continua,
 * por segurança. Nunca duplica: cada aviso tem uma chave única no banco (`avisos_grupo`).
 * Fora de produção ninguém liga a conferência, então o pedido não faz nada.
 */
const global_ = globalThis as unknown as { __synAvisarAgora?: () => Promise<void> };

/** Uma conferência por vez; pedido feito no meio de uma roda outra logo depois (nada fica para trás). */
export function umaPorVez(rodar: () => Promise<unknown>): () => Promise<void> {
  let rodando: Promise<void> | null = null;
  let deNovo = false;
  return () => {
    if (rodando) {
      deNovo = true;
      return rodando;
    }
    rodando = (async () => {
      try {
        do {
          deNovo = false;
          try {
            await rodar();
          } catch (e) {
            console.error("[avisos do grupo]", e instanceof Error ? e.message : e);
          }
        } while (deNovo);
      } finally {
        rodando = null;
      }
    })();
    return rodando;
  };
}

export function ligarAvisosAgora(conferir: (() => Promise<void>) | undefined) {
  global_.__synAvisarAgora = conferir;
}

/** Não espera nem dá erro: quem chamou segue a vida. */
export function pedirAvisosAgora() {
  void global_.__synAvisarAgora?.();
}
