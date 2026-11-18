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

    /** Confere endereço e chave: devolve quantas conexões (instâncias) existem. */
    async testar(): Promise<number> {
      const { status, dados } = await chamar("GET", "/instance/fetchInstances");
      if (status >= 400) throw new Error(`A Evolution respondeu erro ${status}.`);
      return Array.isArray(dados) ? dados.length : 0;
    },

    /**
     * Perfil do WhatsApp conectado: nome, número e endereço da foto (ou null).
     * Aceita os dois formatos que a Evolution já usou na resposta.
     */
    async perfil(instancia: string): Promise<PerfilWhatsapp | null> {
      const { status, dados } = await chamar("GET", `/instance/fetchInstances?instanceName=${nome(instancia)}`);
      if (status === 404) return null;
      const lista = (Array.isArray(dados) ? dados : [dados]) as Record<string, unknown>[];
      const bruto = lista
        .map((x) => ((x.instance as Record<string, unknown> | undefined) ?? x))
        .find((x) => (x.instanceName ?? x.name) === instancia);
      if (!bruto) return null;
      const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
      const dono = texto(bruto.ownerJid) ?? texto(bruto.owner);
      let fotoUrl = texto(bruto.profilePicUrl) ?? texto(bruto.profilePictureUrl);
      // alguns servidores não mandam a foto aqui: pergunta direto pelo número
      if (!fotoUrl && dono) {
        const r = await chamar("POST", `/chat/fetchProfilePictureUrl/${nome(instancia)}`, { number: dono.split("@")[0] });
        if (r.status < 400) fotoUrl = texto(r.dados.profilePictureUrl);
      }
      return {
        nome: texto(bruto.profileName),
        numero: dono ? dono.split("@")[0].split(":")[0] : null,
        fotoUrl: fotoUrl && fotoUrl.startsWith("https://") ? fotoUrl : null,
      };
    },

    async desconectar(instancia: string): Promise<void> {
      await chamar("DELETE", `/instance/logout/${nome(instancia)}`);
    },
  };
}

export type PerfilWhatsapp = { nome: string | null; numero: string | null; fotoUrl: string | null };

export type Evolution = ReturnType<typeof criarEvolution>;

/** Evolution com as chaves de Configurações → APIs (ou do servidor). */
export async function evolution(): Promise<Evolution> {
  const { db } = await import("@/db");
  const { lerChave } = await import("./chaves");
  const banco = await db();
  const [url, apiKey, webhookUrl] = await Promise.all([
    lerChave(banco, "EVOLUTION_URL"),
    lerChave(banco, "EVOLUTION_API_KEY"),
    lerChave(banco, "N8N_WEBHOOK_WHATSAPP"),
  ]);
  if (!url || !apiKey) {
    throw new Error("A Evolution ainda não foi configurada. Cadastre o endereço e a chave em Configurações → APIs.");
  }
  return criarEvolution({ url, apiKey, webhookUrl: webhookUrl || undefined });
}
