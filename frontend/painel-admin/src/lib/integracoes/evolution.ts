import { env } from "@/lib/env";
import { chamarServico } from "./http";

export { IntegracaoIndisponivel } from "./http";

export type StatusEvolution = "conectado" | "desconectado" | "conectando" | "inexistente";

type Config = {
  url: string;
  apiKey: string;
  /** Para onde a Evolution manda as mensagens recebidas (o n8n). */
  webhookUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

const ESTADOS: Record<string, StatusEvolution> = {
  open: "conectado",
  close: "desconectado",
  connecting: "conectando",
};

export function criarEvolution(cfg: Config) {
  const base = cfg.url.replace(/\/+$/, "");
  const nome = (n: string) => encodeURIComponent(n);

  async function chamar(metodo: string, caminho: string, corpo?: unknown) {
    const r = await chamarServico("Evolution", `${base}${caminho}`, {
      metodo,
      cabecalhos: { apikey: cfg.apiKey },
      corpo,
      fetch: cfg.fetch,
      timeoutMs: cfg.timeoutMs,
    });
    if (r.status === 401 || r.status === 403) {
      throw new Error("A Evolution recusou a chave. Confira EVOLUTION_API_KEY no servidor.");
    }
    return r;
  }

  return {
    async criarInstancia(instancia: string): Promise<void> {
      const { status, dados } = await chamar("POST", "/instance/create", {
        instanceName: instancia,
        integration: "WHATSAPP-BAILEYS",
        qrcode: true,
        groupsIgnore: true,
        rejectCall: false,
        ...(cfg.webhookUrl
          ? {
              webhook: {
                url: cfg.webhookUrl,
                byEvents: false,
                base64: false,
                events: ["MESSAGES_UPSERT", "CONNECTION_UPDATE"],
              },
            }
          : {}),
      });
      if (status >= 400) {
        throw new Error(
          JSON.stringify(dados).includes("already in use")
            ? "Já existe uma instância com esse nome na Evolution."
            : `A Evolution recusou a criação (erro ${status}).`,
        );
      }
    },

    async status(instancia: string): Promise<StatusEvolution> {
      const { status, dados } = await chamar("GET", `/instance/connectionState/${nome(instancia)}`);
      if (status === 404) return "inexistente";
      const estado = (dados.instance as { state?: string } | undefined)?.state ?? "";
      return ESTADOS[estado] ?? "desconectado";
    },

    /** Imagem do QR Code para escanear, ou null se já está conectado. */
    async qrCode(instancia: string): Promise<{ base64: string } | null> {
      const { status, dados } = await chamar("GET", `/instance/connect/${nome(instancia)}`);
      if (status === 404) throw new Error("Essa instância não existe mais na Evolution.");
      return typeof dados.base64 === "string" ? { base64: dados.base64 } : null;
    },

    async desconectar(instancia: string): Promise<void> {
      await chamar("DELETE", `/instance/logout/${nome(instancia)}`);
    },
  };
}

export type Evolution = ReturnType<typeof criarEvolution>;

export function evolution(): Evolution {
  const e = env();
  return criarEvolution({
    url: e.EVOLUTION_URL,
    apiKey: e.EVOLUTION_API_KEY,
    webhookUrl: e.N8N_WEBHOOK_WHATSAPP || undefined,
  });
}
