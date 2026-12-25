import type { CanalProspeccao } from "./crm-funil-base";

/** Peças da tela única de Prospecção (24/12/2026) que o navegador também usa. Sem banco aqui. */
export const ABAS_PROSPECCAO = ["chamar", "esperando", "responderam", "encerrados"] as const;
export type AbaProspeccao = (typeof ABAS_PROSPECCAO)[number];
export const NOMES_ABA: Record<AbaProspeccao, string> = {
  chamar: "Para chamar",
  esperando: "Esperando resposta",
  responderam: "Responderam",
  encerrados: "Encerrados",
};

/** De quem são os leads da tela. */
export const DONOS = ["meus", "sem_dono", "todos"] as const;
export type Dono = (typeof DONOS)[number];
export const NOMES_DONO: Record<Dono, string> = { meus: "Meus", sem_dono: "Sem dono", todos: "Todos" };

/** Passados tantos dias sem resposta, é hora de mandar de novo. */
export const DIAS_PARA_COBRAR = 2;
export const POR_PAGINA = 30;

export const ehAba = (v: unknown): v is AbaProspeccao => (ABAS_PROSPECCAO as readonly unknown[]).includes(v);
export const ehDono = (v: unknown): v is Dono => (DONOS as readonly unknown[]).includes(v);

export type LeadProspeccao = {
  id: string;
  empresa: string;
  responsavel: string | null;
  nicho: string | null;
  cidade: string | null;
  bairro: string | null;
  porque: string | null;
  whatsapp: string | null;
  telefone: string | null;
  instagram: string | null;
  email: string | null;
  site: string | null;
  motivoPerda: string | null;
  donoId: string | null;
  tentativas: number;
  ultimoEm: string | null;
  ultimoCanal: CanalProspeccao | null;
};

export type ContagemProspeccao = Record<AbaProspeccao, number>;

/** O que volta de cada clique, para o botão Desfazer. */
export type ParaDesfazer = {
  contatoId: string;
  em: string;
  antes: {
    etapa: string;
    motivoPerda: string | null;
    responsavelId: string | null;
    proximoFollowupEm: string | null;
    proximoContato: string | null;
    ultimoContatoEm: string | null;
  };
  registros: string[];
  tarefasNovas: string[];
  tarefasFeitas: string[];
};

/** "@perfil", "instagram.com/perfil" ou o link inteiro → link do perfil. Só aceita o Instagram. */
export function linkInstagram(v: string | null): string | null {
  const t = (v ?? "").trim();
  if (/^https?:/i.test(t) && !/^https?:\/\/(www\.|m\.)?instagram\.com\//i.test(t)) return null;
  const p = t
    .replace(/^https?:\/\//i, "")
    .replace(/^(www\.|m\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .split(/[/?#\s]/)[0];
  return /^[a-z0-9._]{1,40}$/i.test(p) ? `https://www.instagram.com/${p}/` : null;
}

/** Telefone → link do WhatsApp (com o texto, se tiver). */
export function linkWhatsapp(tel: string | null, texto = ""): string | null {
  const d = (tel ?? "").replace(/\D/g, "");
  if (d.length < 10) return null;
  const n = d.length === 10 || d.length === 11 ? `55${d}` : d;
  return `https://wa.me/${n}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
}

export function haDias(iso: string | null, agora = Date.now()): string {
  if (!iso) return "";
  const dia = (t: number) => Math.floor((t - 3 * 3600_000) / 86_400_000);
  const n = dia(agora) - dia(new Date(iso).getTime());
  return n <= 0 ? "hoje" : n === 1 ? "ontem" : `há ${n} dias`;
}
export const horaDeCobrar = (iso: string | null, agora = Date.now()) => !!iso && agora - new Date(iso).getTime() >= DIAS_PARA_COBRAR * 86_400_000;
