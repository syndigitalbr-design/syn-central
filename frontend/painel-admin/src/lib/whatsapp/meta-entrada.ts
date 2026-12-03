/**
 * MENSAGENS DA META → O MESMO CAMINHO DA EVOLUTION (03/12/2026, etapa 4 da API oficial).
 * O aviso da Meta tem outro formato; aqui ele vira o formato que o painel já grava (o da Evolution),
 * para usar a MESMA gravação: contato, conversa, mensagem, áudio transcrito, humano assumiu, IA.
 * Só funções de traduzir, sem banco (fáceis de testar).
 */
export const PREFIXO_META = "meta:";
/** A "instância" de um número da Meta, para o caminho comum (ex.: "meta:1479077198622938"). */
export const instanciaMeta = (phoneNumberId: string) =>
  `${PREFIXO_META}${phoneNumberId}`;
export const ehMeta = (instancia: string) => instancia.startsWith(PREFIXO_META);
export const phoneNumberIdDe = (instancia: string) =>
  instancia.slice(PREFIXO_META.length);

export type MensagemMeta = {
  id?: string;
  from?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  image?: { id?: string; caption?: string };
  video?: { id?: string; caption?: string };
  document?: { id?: string; caption?: string; filename?: string };
  audio?: { id?: string; voice?: boolean };
  sticker?: { id?: string };
  location?: { name?: string; address?: string };
  contacts?: unknown[];
  interactive?: {
    type?: string;
    button_reply?: { title?: string };
    list_reply?: { title?: string };
  };
  button?: { text?: string };
  reaction?: unknown;
};
export type ValorMeta = {
  metadata?: { phone_number_id?: string; display_phone_number?: string };
  contacts?: { wa_id?: string; profile?: { name?: string } }[];
  messages?: MensagemMeta[];
  statuses?: {
    id?: string;
    status?: string;
    recipient_id?: string;
    errors?: { title?: string; message?: string }[];
  }[];
};

/** Uma mensagem da Meta no formato da Evolution (null = não é conversa: reação, sistema…). */
export function paraFormatoComum(m: MensagemMeta, nomeDoContato?: string) {
  if (!m.id || !m.from) return null;
  let message: Record<string, unknown> | null = null;
  switch (m.type) {
    case "text":
      message = { conversation: m.text?.body ?? "" };
      break;
    case "image":
      message = { imageMessage: { caption: m.image?.caption } };
      break;
    case "video":
      message = { videoMessage: { caption: m.video?.caption } };
      break;
    case "document":
      message = {
        documentMessage: {
          caption: m.document?.caption ?? m.document?.filename,
        },
      };
      break;
    case "audio":
      // a Meta não manda a duração; o id da mídia vai junto para baixar e transcrever
      message = { audioMessage: { seconds: 0 }, metaMidiaId: m.audio?.id };
      break;
    case "sticker":
      message = { stickerMessage: {} };
      break;
    case "location":
      message = { locationMessage: {} };
      break;
    case "contacts":
      message = { contactMessage: {} };
      break;
    case "interactive":
      message = {
        buttonsResponseMessage: {
          selectedDisplayText:
            m.interactive?.button_reply?.title ??
            m.interactive?.list_reply?.title,
        },
      };
      break;
    case "button":
      message = { conversation: m.button?.text ?? "" };
      break;
    default:
      return null; // reação, mensagem de sistema, não suportada
  }
  return {
    key: { id: m.id, remoteJid: `${m.from}@s.whatsapp.net`, fromMe: false },
    pushName: nomeDoContato,
    message,
    messageTimestamp: m.timestamp ? Number(m.timestamp) : undefined,
  };
}

/** Todas as mensagens de um aviso da Meta, já no formato comum, com o número (Phone Number ID) de cada. */
export function mensagensDoAviso(corpo: {
  entry?: { changes?: { field?: string; value?: ValorMeta }[] }[];
}) {
  const saida: {
    phoneNumberId: string;
    dados: NonNullable<ReturnType<typeof paraFormatoComum>>;
  }[] = [];
  for (const e of corpo.entry ?? [])
    for (const c of e.changes ?? []) {
      const v = c.value;
      const pn = v?.metadata?.phone_number_id;
      if (!v || !pn) continue;
      for (const m of v.messages ?? []) {
        const nome = v.contacts?.find((x) => x.wa_id === m.from)?.profile?.name;
        const d = paraFormatoComum(m, nome);
        if (d) saida.push({ phoneNumberId: pn, dados: d });
      }
    }
  return saida;
}

/** Os avisos de entrega (enviada, entregue, lida, falhou) de um aviso da Meta. */
export function statusesDoAviso(corpo: {
  entry?: { changes?: { value?: ValorMeta }[] }[];
}) {
  const saida: { id: string; status: string; erro: string | null }[] = [];
  for (const e of corpo.entry ?? [])
    for (const c of e.changes ?? [])
      for (const s of c.value?.statuses ?? []) {
        if (s.id && s.status)
          saida.push({
            id: s.id,
            status: s.status,
            erro: s.errors?.[0]?.message ?? s.errors?.[0]?.title ?? null,
          });
      }
  return saida;
}
