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

/** Frases de destaque (03/12/2026): aleatórias, curtas, que provocam. Uma diferente a cada vez. */
export const FRASES = [
  "E se estiver mais perto do que a gente pensa?",
  "Quantos clientes falaram com a gente hoje sem a gente perceber?",
  "O próximo grande cliente pode estar no WhatsApp agora.",
  "Quem responde primeiro, fecha primeiro.",
  "Um follow-up a mais pode ser o contrato do mês.",
  "E se hoje for o dia do sim?",
  "A IA cuida da fila. Vocês cuidam do crescimento.",
  "Cada \"vou pensar\" é uma conversa que ainda não terminou.",
  "O cliente não lembra de quem atendeu rápido. Lembra de quem não atendeu.",
  "Pequeno hoje, gigante logo ali.",
  "Qual lead merece uma ligação agora?",
  "Ninguém fica esperando quando a SYN está ligada.",
  "O que separa a gente do próximo nível é uma conversa.",
  "Foco no que move o ponteiro.",
  "Hoje é um bom dia para alguém dizer \"fechado\".",
  "Feito é melhor que perfeito. Bora!",
];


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
  // sem data especial: uma frase aleatória de destaque (meta e conversão ficam na faixa "Hoje")
  return FRASES[(d.sorteio ?? Math.floor(Math.random() * FRASES.length)) % FRASES.length];
}
