import { chamarServico } from "./http";

/** Chat ID do Telegram: número, negativo para grupos (ex.: -1001234567890). */
export function validarChatId(s: string): boolean {
  return /^-?\d+$/.test(s);
}

function traduzirErro(status: number, descricao: string): string {
  const d = descricao.toLowerCase();
  // 404 = token em formato errado; 401 = token recusado
  if (status === 401 || status === 404) return "O Telegram recusou o bot. Confira TELEGRAM_BOT_TOKEN no servidor.";
  if (d.includes("chat not found")) {
    return "O bot não encontrou esse grupo. Confira o Chat ID e se o bot foi adicionado ao grupo.";
  }
  if (status === 403 || d.includes("kicked") || d.includes("not a member")) {
    return "O bot não está no grupo. Adicione o bot ao grupo e tente de novo.";
  }
  if (status === 429) return "O Telegram pediu para esperar um pouco. Tente de novo em instantes.";
  return `O Telegram recusou a mensagem (erro ${status}).`;
}

export function criarTelegram(cfg: { token: string; fetch?: typeof fetch; timeoutMs?: number }) {
  return {
    /** Confere o token: devolve o @ do bot. */
    async quemSouEu(): Promise<string> {
      const { status, dados } = await chamarServico("Telegram", `https://api.telegram.org/bot${cfg.token}/getMe`, {
        fetch: cfg.fetch,
        timeoutMs: cfg.timeoutMs,
      });
      if (status >= 400 || dados.ok === false) throw new Error(traduzirErro(status, String(dados.description ?? "")));
      return String((dados.result as { username?: string } | undefined)?.username ?? "bot");
    },

    async enviar(chatId: string, texto: string): Promise<void> {
      const { status, dados } = await chamarServico(
        "Telegram",
        `https://api.telegram.org/bot${cfg.token}/sendMessage`,
        {
          metodo: "POST",
          corpo: { chat_id: chatId, text: texto, disable_web_page_preview: true },
          fetch: cfg.fetch,
          timeoutMs: cfg.timeoutMs,
        },
      );
      if (status >= 400 || dados.ok === false) {
        throw new Error(traduzirErro(status, String(dados.description ?? "")));
      }
    },
  };
}

/** Telegram com o token de Configurações → APIs (ou do servidor). */
export async function telegram() {
  const { db } = await import("@/db");
  const { lerChave } = await import("./chaves");
  const token = await lerChave(await db(), "TELEGRAM_BOT_TOKEN");
  if (!token) throw new Error("O bot do Telegram ainda não foi configurado. Cadastre o token em Configurações → APIs.");
  return criarTelegram({ token });
}
