/**
 * Partes do formulário do cliente que rodam também no navegador (tipos, limpeza, progresso, texto).
 * O resto (banco e IA) fica em formulario-cliente.ts.
 */
export const TIPOS_PERGUNTA = ["curta", "longa", "unica", "varias", "sugestao"] as const;
export type TipoPergunta = (typeof TIPOS_PERGUNTA)[number];
export const NOMES_TIPO_PERGUNTA: Record<TipoPergunta, string> = {
  curta: "Resposta curta",
  longa: "Texto livre",
  unica: "Escolher uma",
  varias: "Marcar várias",
  sugestao: "Confirmar resposta sugerida",
};

export type Pergunta = {
  id: string;
  texto: string;
  tipo: TipoPergunta;
  /** Opções (unica/varias). Podem ter "___". */
  opcoes?: string[];
  /** unica/varias: tem a opção "Outra" com texto livre. */
  outra?: boolean;
  /** sugestao: a resposta sugerida (pode ter "___"). */
  sugestao?: string;
  /** Dica pequena embaixo da pergunta. */
  ajuda?: string;
};
export type Secao = { id: string; titulo: string; descricao?: string; perguntas: Pergunta[] };
export type Resposta = {
  texto?: string;
  escolhas?: number[];
  outra?: string;
  /** Campos "___": t0,t1… (no texto da pergunta), o2.0 (opção 2, 1º campo), s0… (na sugestão). */
  lacunas?: Record<string, string>;
  /** sugestao: true = "está bom assim"; false = escreveu a dela em `texto`. */
  ok?: boolean;
};
export type Formulario = {
  titulo: string;
  intro?: string;
  secoes: Secao[];
  status: "rascunho" | "enviado" | "respondido";
  enviadoEm?: string;
  respondidoEm?: string;
  atualizadoEm?: string;
  respostas?: Record<string, Resposta>;
  /** Quem respondeu por último (nome do login do cliente). */
  respondidoPor?: string;
  /** Quando a SYN abriu as respostas no painel (10/12/2026): até lá, a aba fica vermelha ("é a sua vez"). */
  lidoEm?: string;
};

export const LACUNA = /_{3,}/g;
export const partesComLacunas = (t: string) => t.split(LACUNA);
const novoId = () => Math.random().toString(36).slice(2, 10);
const corta = (t: unknown, n: number) => (typeof t === "string" ? t.trim().slice(0, n) : "");

/** Limpa o que veio da IA ou do editor: tipos certos, limites, ids. Nunca confia no que chegou. */
export function normalizarEstrutura(bruto: unknown): Pick<Formulario, "titulo" | "intro" | "secoes"> {
  const o = (bruto ?? {}) as Record<string, unknown>;
  const secoes = (Array.isArray(o.secoes) ? o.secoes : []).slice(0, 30).flatMap((s): Secao[] => {
    const x = (s ?? {}) as Record<string, unknown>;
    const perguntas = (Array.isArray(x.perguntas) ? x.perguntas : []).slice(0, 60).flatMap((p): Pergunta[] => {
      const y = (p ?? {}) as Record<string, unknown>;
      const texto = corta(y.texto, 600);
      if (!texto) return [];
      const tipo = (TIPOS_PERGUNTA as readonly string[]).includes(String(y.tipo)) ? (y.tipo as TipoPergunta) : "curta";
      const opcoes = (Array.isArray(y.opcoes) ? y.opcoes : []).map((v) => corta(v, 200)).filter(Boolean).slice(0, 20);
      const ehEscolha = tipo === "unica" || tipo === "varias";
      return [
        {
          id: corta(y.id, 20).replace(/[^\w-]/g, "") || novoId(),
          texto,
          tipo: ehEscolha && opcoes.length === 0 ? "curta" : tipo,
          ...(ehEscolha && opcoes.length ? { opcoes } : {}),
          ...(ehEscolha && y.outra ? { outra: true } : {}),
          ...(tipo === "sugestao" ? { sugestao: corta(y.sugestao, 600) || "___" } : {}),
          ...(corta(y.ajuda, 300) ? { ajuda: corta(y.ajuda, 300) } : {}),
        },
      ];
    });
    const titulo = corta(x.titulo, 120);
    if (!titulo && !perguntas.length) return [];
    return [{ id: corta(x.id, 20).replace(/[^\w-]/g, "") || novoId(), titulo: titulo || "Sem título", ...(corta(x.descricao, 400) ? { descricao: corta(x.descricao, 400) } : {}), perguntas }];
  });
  // ids repetidos (IA ou cópia) ganham um novo, para as respostas não se misturarem
  const vistos = new Set<string>();
  for (const s of secoes)
    for (const p of s.perguntas) {
      if (vistos.has(p.id)) p.id = novoId();
      vistos.add(p.id);
    }
  return { titulo: corta(o.titulo, 120) || "Formulário", ...(corta(o.intro, 800) ? { intro: corta(o.intro, 800) } : {}), secoes };
}

/** Só as respostas de perguntas que existem, com limites. */
export function normalizarRespostas(f: Pick<Formulario, "secoes">, bruto: unknown): Record<string, Resposta> {
  const o = (bruto ?? {}) as Record<string, Record<string, unknown>>;
  const out: Record<string, Resposta> = {};
  for (const s of f.secoes)
    for (const p of s.perguntas) {
      const r = o[p.id];
      if (!r || typeof r !== "object") continue;
      const lacunas: Record<string, string> = {};
      if (r.lacunas && typeof r.lacunas === "object")
        for (const [k, v] of Object.entries(r.lacunas as Record<string, unknown>).slice(0, 80)) if (/^[tso][\d.]*$/.test(k) && corta(v, 300)) lacunas[k] = corta(v, 300);
      const escolhas = Array.isArray(r.escolhas) ? [...new Set(r.escolhas.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < (p.opcoes?.length ?? 0)))] : [];
      const x: Resposta = {
        ...(corta(r.texto, 4000) ? { texto: corta(r.texto, 4000) } : {}),
        ...(escolhas.length ? { escolhas: p.tipo === "unica" ? escolhas.slice(0, 1) : escolhas } : {}),
        ...(corta(r.outra, 500) ? { outra: corta(r.outra, 500) } : {}),
        ...(Object.keys(lacunas).length ? { lacunas } : {}),
        ...(typeof r.ok === "boolean" ? { ok: r.ok } : {}),
      };
      if (Object.keys(x).length) out[p.id] = x;
    }
  return out;
}

/** A pergunta foi respondida? */
export function respondida(p: Pergunta, r: Resposta | undefined) {
  if (!r) return false;
  if (p.tipo === "sugestao") return r.ok === true || !!r.texto;
  if (p.tipo === "unica" || p.tipo === "varias") return !!r.escolhas?.length || !!r.outra;
  return !!r.texto || !!(r.lacunas && Object.keys(r.lacunas).some((k) => k.startsWith("t")));
}

export function progresso(f: Pick<Formulario, "secoes" | "respostas">) {
  const todas = f.secoes.flatMap((s) => s.perguntas);
  const feitas = todas.filter((p) => respondida(p, f.respostas?.[p.id])).length;
  return { feitas, total: todas.length };
}

/** Troca os "___" pelo que foi preenchido (vazio fica "___"). */
function preencher(t: string, lacunas: Record<string, string> | undefined, prefixo: string) {
  const partes = partesComLacunas(t);
  return partes.map((parte, i) => (i < partes.length - 1 ? `${parte}${lacunas?.[`${prefixo}${i}`] || "___"}` : parte)).join("");
}

/** As respostas em texto corrido (para ler, copiar ou mandar para a base da IA). */
export function respostasEmTexto(f: Formulario) {
  const linhas: string[] = [];
  f.secoes.forEach((s, i) => {
    linhas.push(`${i + 1}. ${s.titulo.toUpperCase()}`);
    s.perguntas.forEach((p, j) => {
      const r = f.respostas?.[p.id];
      const num = `${i + 1}.${j + 1}`;
      const pergunta = partesComLacunas(p.texto).length > 1 ? preencher(p.texto, r?.lacunas, "t") : p.texto;
      let resp = "";
      if (p.tipo === "unica" || p.tipo === "varias") {
        const marcadas = (r?.escolhas ?? []).map((k) => preencher(p.opcoes?.[k] ?? "", r?.lacunas, `o${k}.`));
        if (r?.outra) marcadas.push(`Outra: ${r.outra}`);
        resp = marcadas.join("; ");
      } else if (p.tipo === "sugestao") {
        resp = r?.ok ? preencher(p.sugestao ?? "", r.lacunas, "s") : (r?.texto ?? "");
      } else resp = r?.texto ?? "";
      const semResposta = !respondida(p, r);
      linhas.push(partesComLacunas(p.texto).length > 1 && !resp ? `${num} ${pergunta}${semResposta ? " (sem resposta)" : ""}` : `${num} ${pergunta} → ${resp || "(sem resposta)"}`);
    });
    linhas.push("");
  });
  return linhas.join("\n").trim();
}

