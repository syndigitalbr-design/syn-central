import type { Db } from "@/db";
import type { Evolution } from "../integracoes/evolution";
import { configMeta, criarMeta, type Meta } from "../integracoes/meta";

/**
 * A "PORTA" ÚNICA DE ENVIO DO WHATSAPP (03/12/2026, etapa 3 da API oficial).
 * Tudo o que manda mensagem (IA, partes do modo humanizado, follow-up, lembretes da agenda) fala com
 * esta porta, sem saber se o cliente está na Evolution (QR Code) ou na API oficial da Meta. Cada
 * provedor sabe fazer: texto (com "digitando…" antes), marcar como lida, mídia e modelo aprovado.
 *
 * Diferenças da Meta que a porta já cuida:
 * - "digitando…" só existe respondendo a uma mensagem recebida (precisa do id dela) e dura no máximo
 *   ~25 s: a porta reenvia a cada 20 s enquanto espera e nunca segura mais que o tempo pedido;
 * - modelo (template) só existe na Meta; na Evolution a porta recusa com uma frase clara.
 */
export type Midia = {
  tipo: "image" | "audio" | "document" | "video";
  /** Link público do arquivo. */
  url?: string;
  /** Ou o próprio arquivo em base64 (18/12/2026: arquivos da base, só na Evolution). */
  base64?: string;
  mimetype?: string;
  legenda?: string;
  nomeArquivo?: string;
};
export type Modelo = { nome: string; idioma?: string; variaveis?: string[] };

export type ProvedorWhatsApp = {
  tipo: "evolution" | "meta";
  /** Manda texto. `digitarMs` = quanto tempo mostrar "digitando…" antes; `respondendo` = id da mensagem recebida (Meta usa para o "digitando"). */
  enviarTexto(
    para: string,
    texto: string,
    opcoes?: { digitarMs?: number; respondendo?: string | null },
  ): Promise<string | null>;
  marcarLida(mensagemId: string): Promise<void>;
  /** Só mostra "digitando…" por `ms` e volta quando acaba (11/12/2026: enquanto a IA pensa). */
  mostrarDigitando(para: string, ms: number, respondendo?: string | null): Promise<void>;
  enviarMidia(para: string, m: Midia): Promise<string | null>;
  enviarModelo(para: string, m: Modelo): Promise<string | null>;
};

type Esperar = (ms: number) => Promise<void>;
const esperarDeVerdade: Esperar = (ms) =>
  new Promise((r) => setTimeout(r, Math.max(0, ms)));
/** A Meta mantém o "digitando…" por ~25 s: reenviamos a cada 20 s. */
export const META_DIGITANDO_MS = 20_000;

/** Pedaço de "digitando…" enquanto a IA pensa: curto, para parar logo quando a resposta fica pronta. */
export const PENSANDO_PEDACO_MS = 4_000;
/** Teto do "digitando enquanto pensa" (se a IA travar, o contato não fica vendo "digitando" para sempre). */
export const PENSANDO_MAX_MS = 90_000;

/**
 * "Digitando…" enquanto a IA pensa (11/12/2026, pedido do Matheus: "parecer humano digitando, não uma
 * resposta seca"). Repete pedaços curtos até chamarem a função devolvida, que para e espera o pedaço
 * que está no ar terminar (assim o "digitando" do envio não se embola com este). Erro = para calado:
 * o "digitando" nunca atrapalha a resposta.
 */
export function digitarEnquantoPensa(
  porta: Pick<ProvedorWhatsApp, "mostrarDigitando">,
  para: string,
  respondendo: string | null = null,
  agora: () => number = Date.now,
): () => Promise<void> {
  let parou = false;
  let acordar = () => {};
  // cada pedaço dura no mínimo o seu tempo (se o provedor voltar na hora, não vira uma enxurrada de
  // pedidos); a espera acaba na hora em que mandam parar
  const dormir = (ms: number) =>
    new Promise<void>((r) => {
      const t = setTimeout(r, ms);
      acordar = () => {
        clearTimeout(t);
        r();
      };
    });
  const inicio = agora();
  const rodando = (async () => {
    while (!parou && agora() - inicio < PENSANDO_MAX_MS) {
      const t0 = agora();
      try {
        await porta.mostrarDigitando(para, PENSANDO_PEDACO_MS, respondendo);
      } catch {
        return;
      }
      const resto = PENSANDO_PEDACO_MS - (agora() - t0);
      if (resto > 0 && !parou) await dormir(resto);
    }
  })();
  return async () => {
    parou = true;
    acordar();
    await rodando;
  };
}

/** Evolution (QR Code): o "digitando" vai junto com o envio (delay). */
export function provedorEvolution(
  evo: () => Promise<Evolution>,
  instancia: string,
): ProvedorWhatsApp {
  return {
    tipo: "evolution",
    async enviarTexto(para, texto, o = {}) {
      return (await evo()).enviarTexto(
        instancia,
        para,
        texto,
        o.digitarMs ?? 1500,
      );
    },
    async marcarLida() {
      // a Evolution marca sozinha quando a conversa é aberta no celular; nada a fazer
    },
    async mostrarDigitando(para, ms) {
      await (await evo()).digitando(instancia, para, ms);
    },
    async enviarMidia(para, m) {
      return (await evo()).enviarMidia(instancia, para, m);
    },
    async enviarModelo() {
      throw new Error("Modelos de mensagem só existem na API oficial da Meta.");
    },
  };
}

/** API oficial da Meta, por um número (Phone Number ID). */
export function provedorMeta(
  meta: Meta,
  phoneNumberId: string,
  esperar: Esperar = esperarDeVerdade,
): ProvedorWhatsApp {
  const so = (numero: string) => numero.replace(/\D/g, "");
  return {
    tipo: "meta",
    async enviarTexto(para, texto, o = {}) {
      let falta = Math.max(0, o.digitarMs ?? 0);
      if (o.respondendo && falta > 0) {
        // "digitando…" (e a mensagem do contato aparece como lida), reenviado enquanto espera
        while (falta > 0) {
          await meta
            .lida(phoneNumberId, o.respondendo, true)
            .catch(() => undefined);
          const agora = Math.min(falta, META_DIGITANDO_MS);
          await esperar(agora);
          falta -= agora;
        }
      } else if (falta > 0) await esperar(falta);
      return meta.enviar(phoneNumberId, {
        to: so(para),
        type: "text",
        text: { body: texto, preview_url: true },
      });
    },
    async marcarLida(mensagemId) {
      await meta.lida(phoneNumberId, mensagemId);
    },
    async mostrarDigitando(_para, _ms, respondendo) {
      // na Meta o "digitando…" precisa do id da mensagem recebida e dura ~25 s sozinho: só avisa e
      // volta na hora (quem espera é o digitarEnquantoPensa, que para assim que a resposta fica pronta)
      if (respondendo) await meta.lida(phoneNumberId, respondendo, true).catch(() => undefined);
    },
    async enviarMidia(para, m) {
      if (!m.url)
        throw new Error("A API oficial da Meta ainda não manda arquivo guardado no painel (só por link).");
      return meta.enviar(phoneNumberId, {
        to: so(para),
        type: m.tipo,
        [m.tipo]: {
          link: m.url,
          ...(m.legenda && m.tipo !== "audio" ? { caption: m.legenda } : {}),
          ...(m.nomeArquivo && m.tipo === "document"
            ? { filename: m.nomeArquivo }
            : {}),
        },
      });
    },
    async enviarModelo(para, m) {
      return meta.enviar(phoneNumberId, {
        to: so(para),
        type: "template",
        template: {
          name: m.nome,
          language: { code: m.idioma ?? "pt_BR" },
          ...(m.variaveis?.length
            ? {
                components: [
                  {
                    type: "body",
                    parameters: m.variaveis.map((text) => ({
                      type: "text",
                      text,
                    })),
                  },
                ],
              }
            : {}),
        },
      });
    },
  };
}

/** A Meta pronta para enviar, com as chaves de Configurações → APIs (null = falta o token). */
export async function metaDoPainel(
  db: Db,
  tokenProprio?: string | null,
): Promise<Meta | null> {
  const c = await configMeta(db);
  const token = tokenProprio || c.token;
  return token
    ? criarMeta({
        token,
        appSecret: c.appSecret,
        versao: c.versao,
        timeoutMs: 20_000,
      })
    : null;
}

/** O que o painel sabe da conexão de um cliente (a etapa 4 adiciona o tipo e o número da Meta). */
/** O WhatsApp do cliente está pronto para mandar? (Evolution conectada ou número da Meta ativo) */
export function whatsappPronto(w: {
  status: string;
  instancia: string | null;
  conexao?: string | null;
  metaPhoneNumberId?: string | null;
}) {
  if (w.status !== "conectado") return false;
  return w.conexao === "meta" ? !!w.metaPhoneNumberId : !!w.instancia;
}

export type ConexaoCliente = {
  instancia: string | null;
  conexao?: string | null;
  metaPhoneNumberId?: string | null;
  metaToken?: string | null;
  metaTokenCifrado?: string | null;
};

/**
 * A porta certa para o cliente: API oficial se ele estiver na Meta (com o número cadastrado), senão a
 * Evolution. Sem token da Meta salvo, avisa em vez de mandar pelo caminho errado.
 */
export async function provedorDoCliente(
  db: Db,
  w: ConexaoCliente,
  evo: () => Promise<Evolution>,
): Promise<ProvedorWhatsApp> {
  if (w.conexao === "meta") {
    if (!w.metaPhoneNumberId)
      throw new Error(
        "O cliente está na API oficial, mas o número da Meta não foi cadastrado.",
      );
    const { decifrar } = await import("../seguranca/cripto");
    const meta = await metaDoPainel(
      db,
      w.metaToken ?? (w.metaTokenCifrado ? decifrar(w.metaTokenCifrado) : null),
    );
    if (!meta)
      throw new Error(
        "Falta o token da Meta em Configurações → APIs → WhatsApp oficial (Meta).",
      );
    return provedorMeta(meta, w.metaPhoneNumberId);
  }
  if (!w.instancia)
    throw new Error("O cliente ainda não tem WhatsApp conectado.");
  return provedorEvolution(evo, w.instancia);
}
