/**
 * RITMO DAS RESPOSTAS DA IA (02/12/2026; desenho em docs/superpowers/specs/2026-12-02-ritmo-ia-design.md).
 * Só cálculo, sem banco: o que juntar, como quebrar a resposta em partes e quando cada parte começa a
 * "digitar" e quanto tempo digita. Quem grava a fila é o atendente; quem manda é o carteiro.
 */
export const MODOS_RITMO = ["padrao", "realista"] as const;
export type ModoRitmo = (typeof MODOS_RITMO)[number];

export type Andamento = {
  /** Silêncio do contato antes de responder (junta mensagens picadas), em segundos. */
  juntarSeg: number;
  /** Silêncio antes de começar a digitar, em segundos. */
  silencioSeg: number;
  /** Velocidade de digitação: letras por segundo. */
  letrasPorSeg: number;
  /** Teto do "digitando" de cada mensagem, em segundos. */
  maxDigitandoSeg: number;
};

export type ConfigRitmo = {
  /** Contato que respondeu a IA dentro desta janela (segundos) está "rápido". */
  janelaRapida: { de: number; ate: number };
  normal: Andamento;
  rapido: Andamento;
  /** Pausa entre uma parte e a próxima, em segundos. */
  pausaEntrePartesSeg: number;
  /** No máximo quantas mensagens por resposta. */
  maxPartes: number;
};

export const RITMO_PADRAO: ConfigRitmo = {
  janelaRapida: { de: 0, ate: 40 },
  normal: {
    juntarSeg: 8,
    silencioSeg: 3,
    letrasPorSeg: 5,
    maxDigitandoSeg: 25,
  },
  rapido: {
    juntarSeg: 4,
    silencioSeg: 1,
    letrasPorSeg: 8,
    maxDigitandoSeg: 15,
  },
  pausaEntrePartesSeg: 1.5,
  maxPartes: 4,
};

const entre = (v: unknown, min: number, max: number, padrao: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
};

function andamento(v: Partial<Andamento> | undefined, p: Andamento): Andamento {
  return {
    juntarSeg: entre(v?.juntarSeg, 0, 120, p.juntarSeg),
    silencioSeg: entre(v?.silencioSeg, 0, 60, p.silencioSeg),
    letrasPorSeg: entre(v?.letrasPorSeg, 1, 40, p.letrasPorSeg),
    maxDigitandoSeg: entre(v?.maxDigitandoSeg, 1, 60, p.maxDigitandoSeg),
  };
}

/** O que está salvo, com tudo dentro dos limites (o que faltar vem do padrão). */
export function lerRitmo(v: unknown): ConfigRitmo {
  const c = (v ?? {}) as Partial<ConfigRitmo>;
  const de = entre(c.janelaRapida?.de, 0, 3600, RITMO_PADRAO.janelaRapida.de);
  return {
    janelaRapida: {
      de,
      ate: Math.max(
        de,
        entre(c.janelaRapida?.ate, 0, 3600, RITMO_PADRAO.janelaRapida.ate),
      ),
    },
    normal: andamento(c.normal, RITMO_PADRAO.normal),
    rapido: andamento(c.rapido, RITMO_PADRAO.rapido),
    pausaEntrePartesSeg: entre(
      c.pausaEntrePartesSeg,
      0,
      30,
      RITMO_PADRAO.pausaEntrePartesSeg,
    ),
    maxPartes: Math.round(entre(c.maxPartes, 1, 8, RITMO_PADRAO.maxPartes)),
  };
}

/** O contato respondeu a última mensagem da IA dentro da janela? (null = a IA ainda não tinha falado) */
export function contatoRapido(
  ultimaDaIa: Date | null,
  respostaDoContato: Date,
  janela: ConfigRitmo["janelaRapida"],
): boolean {
  if (!ultimaDaIa) return false;
  const seg = (respostaDoContato.getTime() - ultimaDaIa.getTime()) / 1000;
  return seg >= janela.de && seg <= janela.ate;
}

export const MARCA_PARTE = "[[SYN:PARTE]]";

/** Instrução para a IA (só no modo realista): onde quebrar a resposta em mensagens. */
export const BLOCO_PARTES = [
  "Mensagens em partes (registro interno; a pessoa nunca vê a marca):",
  `Escreva como uma pessoa no WhatsApp: em mensagens curtas, uma ideia por mensagem. Sempre que a resposta tiver mais de uma frase ou mais de uma ideia, quebre em 2 ou mais mensagens, escrevendo a marca ${MARCA_PARTE} sozinha numa linha entre uma mensagem e outra (ou deixando uma linha em branco entre elas).`,
  "Exemplo: “Oi, Maria! Tudo bem? 😊” [[SYN:PARTE]] “Temos sim, amanhã às 9h ou às 10h30.” [[SYN:PARTE]] “Qual fica melhor para você?”",
  "Só uma frase curta vai numa mensagem só. Nunca quebre no meio de uma frase, de uma lista ou de um valor. No máximo 4 mensagens.",
  "Se a pessoa mandou várias mensagens seguidas sobre o mesmo assunto, responda tudo junto, sem repetir cada pergunta.",
].join("\n");

/**
 * Quebra a resposta: pela marca da IA e por cada parágrafo (linha em branco), sempre (03/12/2026, pedido
 * do Matheus: "parágrafo quebrado vira 2 mensagens, parece mais humano"). Junta o que passar do máximo.
 */
export function dividirResposta(texto: string, maxPartes: number): string[] {
  const limpo = texto.trim();
  if (!limpo) return [];
  let partes = limpo
    .split(/\[\[\s*SYN:PARTE\s*\]\]?/i)
    .flatMap((p) => p.split(/\n\s*\n/));
  partes = partes.map((p) => p.trim()).filter(Boolean);
  if (partes.length > maxPartes)
    partes = [
      ...partes.slice(0, maxPartes - 1),
      partes.slice(maxPartes - 1).join("\n\n"),
    ];
  return partes.length
    ? partes
    : [limpo.replace(/\[\[\s*SYN:PARTE\s*\]\]?/gi, "").trim()].filter(Boolean);
}

export type ParteAgendada = {
  ordem: number;
  texto: string;
  iniciarEm: Date;
  digitarMs: number;
};

const MIN_DIGITANDO_MS = 1_500;

/**
 * Modo padrão: uma parte só. 30% em silêncio, 70% digitando, a mensagem chega no fim do tempo total
 * (contado da última mensagem do contato). Se a IA demorou para gerar, digita pelo menos 1,5 s.
 */
export function planoPadrao(
  texto: string,
  ultimaDoContato: Date,
  totalSeg: number,
  agora: Date,
): ParteAgendada[] {
  const fim = ultimaDoContato.getTime() + totalSeg * 1000;
  return [
    {
      ordem: 0,
      texto,
      iniciarEm: agora,
      digitarMs: Math.max(MIN_DIGITANDO_MS, fim - agora.getTime()),
    },
  ];
}

/** Modo realista: cada parte digita pelo tamanho (com teto), com silêncio antes e pausa entre elas. */
export function planoRealista(
  partes: string[],
  a: Andamento,
  pausaSeg: number,
  ultimaDoContato: Date,
  agora: Date,
): ParteAgendada[] {
  let t = Math.max(
    agora.getTime(),
    ultimaDoContato.getTime() + a.silencioSeg * 1000,
  );
  return partes.map((texto, ordem) => {
    const digitarMs = Math.round(
      Math.min(
        a.maxDigitandoSeg * 1000,
        Math.max(MIN_DIGITANDO_MS, (texto.length / a.letrasPorSeg) * 1000),
      ),
    );
    if (ordem > 0) t += pausaSeg * 1000;
    const parte = { ordem, texto, iniciarEm: new Date(t), digitarMs };
    t += digitarMs;
    return parte;
  });
}

/**
 * JEITOS PRONTOS do modo humanizado (03/12/2026, pedido do Matheus: "muito confuso de configurar").
 * Um clique escolhe todos os números; "Do meu jeito" deixa ajustar cada um.
 */
export const JEITOS_RITMO = {
  agil: {
    nome: "Ágil",
    frase:
      "Responde rápido, como alguém com o celular na mão. Bom para pedidos, delivery e dúvidas rápidas.",
    config: {
      janelaRapida: { de: 0, ate: 60 },
      normal: {
        juntarSeg: 4,
        silencioSeg: 1,
        letrasPorSeg: 9,
        maxDigitandoSeg: 10,
      },
      rapido: {
        juntarSeg: 2,
        silencioSeg: 0.5,
        letrasPorSeg: 12,
        maxDigitandoSeg: 6,
      },
      pausaEntrePartesSeg: 1,
      maxPartes: 3,
    },
  },
  natural: {
    nome: "Natural",
    frase:
      "O ritmo de uma recepcionista atenta: espera a pessoa terminar, digita no tempo certo. O recomendado.",
    config: RITMO_PADRAO,
  },
  calmo: {
    nome: "Calmo",
    frase:
      "Sem pressa, mais pensado. Bom para clínicas e atendimentos em que a pessoa escreve textos longos.",
    config: {
      janelaRapida: { de: 0, ate: 40 },
      normal: {
        juntarSeg: 12,
        silencioSeg: 6,
        letrasPorSeg: 4,
        maxDigitandoSeg: 35,
      },
      rapido: {
        juntarSeg: 6,
        silencioSeg: 2,
        letrasPorSeg: 6,
        maxDigitandoSeg: 20,
      },
      pausaEntrePartesSeg: 2.5,
      maxPartes: 4,
    },
  },
} as const satisfies Record<
  string,
  { nome: string; frase: string; config: ConfigRitmo }
>;
export type JeitoRitmo = keyof typeof JEITOS_RITMO | "personalizado";

/** Qual jeito pronto bate com o que está salvo ("personalizado" se mexeram nos números). */
export function jeitoDoRitmo(c: ConfigRitmo): JeitoRitmo {
  for (const [id, j] of Object.entries(JEITOS_RITMO))
    if (JSON.stringify(lerRitmo(j.config)) === JSON.stringify(c))
      return id as JeitoRitmo;
  return "personalizado";
}

/** Resumo em português do que o ritmo faz (cartões da tela). */
export function resumoDoRitmo(c: ConfigRitmo) {
  const s = (n: number) => `${String(n).replace(".", ",")} s`;
  const exemplo = Math.round(
    Math.min(
      c.normal.maxDigitandoSeg,
      Math.max(1.5, 120 / c.normal.letrasPorSeg),
    ),
  );
  return [
    `Espera o contato terminar de escrever: ${s(c.normal.juntarSeg)}`,
    `Começa a digitar ${s(c.normal.silencioSeg)} depois`,
    `Uma resposta média fica ${exemplo} s em "digitando…"`,
    `Respostas longas viram até ${c.maxPartes} mensagens`,
  ];
}
