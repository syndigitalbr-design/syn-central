import { FRASES_DESTAQUE } from "./frases-destaque";
import { FRASES_SABIAS, type FraseSabia } from "./frases-sabias";

/**
 * FRASE DO DIA NO INÍCIO (02/12/2026): uma linha só, discreta, embaixo da saudação. Vale a primeira
 * que existir: aniversário de alguém da equipe, feriado ou data especial, quanto falta para a meta
 * de hoje, a conversão do mês ou uma frase de motivação que muda a cada dia.
 */
const dois = (n: number) => String(n).padStart(2, "0");

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

const FIXAS: Record<string, string> = {
  "01-01": "Feliz Ano Novo! 🎆 Que este ano seja de muitos clientes atendidos.",
  "04-21": "Hoje é Tiradentes, feriado nacional. 🇧🇷",
  "05-01": "Feliz Dia do Trabalho! 💪",
  "06-12": "Feliz Dia dos Namorados! ❤️",
  "09-07": "Hoje é Independência do Brasil. 🇧🇷",
  "10-12": "Dia de Nossa Senhora Aparecida e Dia das Crianças. 🎈",
  "10-15": "Feliz Dia do Professor! 📚",
  "11-02": "Hoje é Finados, feriado nacional.",
  "11-15": "Hoje é Proclamação da República, feriado nacional. 🇧🇷",
  "11-20": "Hoje é Dia da Consciência Negra, feriado nacional.",
  "12-24": "Feliz véspera de Natal! 🎄",
  "12-25": "Feliz Natal! 🎄 Obrigado por mais um ano construindo a SYN.",
  "12-31": "Último dia do ano! 🥂 Feliz Ano Novo antecipado.",
};

/** Feriado ou data especial de hoje (dia no horário de Brasília). */
export function dataEspecial(diaLocal: Date): string | null {
  const ano = diaLocal.getUTCFullYear();
  const chave = `${dois(diaLocal.getUTCMonth() + 1)}-${dois(diaLocal.getUTCDate())}`;
  const p = pascoa(ano).getTime();
  const dia = Date.UTC(ano, diaLocal.getUTCMonth(), diaLocal.getUTCDate());
  const desde = Math.round((dia - p) / 86_400_000);
  const moveis: Record<number, string> = {
    [-48]: "É Carnaval! 🎉 Se a equipe folgar, a IA segura o atendimento.",
    [-47]: "É Carnaval! 🎉 Se a equipe folgar, a IA segura o atendimento.",
    [-2]: "Hoje é Sexta-feira Santa, feriado nacional.",
    0: "Feliz Páscoa! 🐣",
    60: "Hoje é Corpus Christi.",
  };
  return moveis[desde] ?? FIXAS[chave] ?? null;
}

/** Frases de destaque (mais de 1000, em frases-destaque.ts). */
export const FRASES = FRASES_DESTAQUE;

/** Ordem embaralhada fixa (mesma semente sempre): ninguém vê a mesma sequência do arquivo. */
function embaralhar(total: number, semente: number): number[] {
  const ordem = Array.from({ length: total }, (_, i) => i);
  const aleatorio = () => {
    semente = (semente * 1103515245 + 12345) % 2147483648;
    return semente / 2147483648;
  };
  for (let i = ordem.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
  }
  return ordem;
}
const ORDEM = embaralhar(FRASES.length, 20261203);
const ORDEM_SABIAS = embaralhar(FRASES_SABIAS.length, 19720615);
const TROCA_MS = 30 * 60_000;

/** A frase da vez: troca a cada 30 minutos e só repete depois de passar por todas (3 semanas+). */
export function fraseDaVez(agora: Date): string {
  return FRASES[ORDEM[Math.floor(agora.getTime() / TROCA_MS) % ORDEM.length]];
}

/** A frase de filósofo/gênio da vez (100, embaixo da frase de destaque): troca a cada 30 minutos. */
export function fraseSabiaDaVez(agora: Date): FraseSabia {
  return FRASES_SABIAS[ORDEM_SABIAS[Math.floor(agora.getTime() / TROCA_MS) % ORDEM_SABIAS.length]];
}



export type DadosFrase = {
  agora: Date;
  /** Nome e dia/mês ("05/03") do aniversário de cada pessoa da equipe. */
  aniversarios: { nome: string; diaMes: string }[];
  /** Metas da equipe de hoje: o que falta. */
  metasHoje: { nome: string; falta: number }[];
  /** Fechados e perdidos no mês (para a conversão). */
  fechadosMes: number;
  perdidosMes: number;
  /** Para os testes: qual frase sair (senão é sorteada). */
  sorteio?: number;
};

export function fraseDoDia(d: DadosFrase): string {
  const local = new Date(d.agora.getTime() - 3 * 3600_000);
  const hoje = `${dois(local.getUTCDate())}/${dois(local.getUTCMonth() + 1)}`;
  const quem = d.aniversarios.filter((a) => a.diaMes === hoje).map((a) => a.nome.trim().split(/\s+/)[0]);
  if (quem.length) return `Feliz aniversário, ${quem.join(" e ")}! 🎂`;
  const especial = dataEspecial(local);
  if (especial) return especial;
  // sem data especial: a frase de destaque da vez (troca a cada 30 min, sem repetir)
  return d.sorteio !== undefined ? FRASES[d.sorteio % FRASES.length] : fraseDaVez(d.agora);
}
