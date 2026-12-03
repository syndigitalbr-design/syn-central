/**
 * PROSPECÇÃO COM IA (03/12/2026, pedido do Matheus). Sem banco: roda no navegador e no servidor.
 * 1. `promptDeProspeccao` monta o texto para colar no ChatGPT/Claude (nicho, cidade, quantos).
 * 2. `lerTabelaColada` lê a resposta colada (tabela com tabs, com | ou ;), em QUALQUER ordem de colunas,
 *    e padroniza: Nome · Nicho · Cidade · Bairro · WhatsApp · Instagram · Site · Por quê.
 *    Ex.: o cabeçalho "Barbearia" (que não é nome de coluna) vira o nicho, e "Sorocaba, Vila Jardini"
 *    em "Cidade/bairro" vira cidade Sorocaba e bairro Vila Jardini.
 */
export const COLUNAS_PADRAO = [
  "Nome",
  "Nicho",
  "Cidade",
  "Bairro",
  "WhatsApp",
  "Instagram",
  "Por quê",
] as const;

export function promptDeProspeccao(p: {
  nicho: string;
  cidade: string;
  bairros?: string;
  quantos?: number;
  jaTenho?: string[];
}) {
  const quantos = Math.min(Math.max(Math.round(p.quantos || 30), 5), 100);
  const nicho = p.nicho.trim() || "[NICHO]";
  const cidade = p.cidade.trim() || "[CIDADE]";
  const bairros = p.bairros?.trim();
  const ja = (p.jaTenho ?? []).filter(Boolean).slice(0, 80);
  return [
    `Pesquise na internet (Google Maps, Instagram e sites) ${quantos} empresas REAIS do nicho "${nicho}" em ${cidade}${bairros ? `, de preferência nos bairros: ${bairros}` : ""}.`,
    "",
    "Elas vão ser abordadas pela SYN, que coloca uma atendente com IA no WhatsApp da empresa: responde na hora, 24 horas, tira dúvidas, agenda horários e faz follow-up de quem sumiu.",
    "",
    "Prefira empresas com mais chance de precisar disso:",
    "- muitas avaliações no Google (muito movimento = muita mensagem para responder);",
    "- preço ou ticket mais alto;",
    "- atendem com hora marcada / agendamento;",
    "- usam o WhatsApp como canal principal de contato;",
    "- avaliações reclamando de demora para responder ou de difícil agendamento;",
    "- mais de uma unidade ou horário estendido.",
    "",
    "Regras:",
    "- Só empresas que existem de verdade. NÃO invente nome, número nem perfil.",
    "- WhatsApp: celular com DDD, do jeito que aparece no Google, no Instagram ou no site (ex.: 15 99821-2326). Se não achar um celular, deixe vazio. Telefone fixo não serve.",
    "- Instagram no formato @perfil (vazio se não achar).",
    "- Bairro: só o nome do bairro.",
    "- Por quê: em até 12 palavras, com números quando tiver (ex.: 837 avaliações, preço alto, agenda pelo WhatsApp).",
    "- Não repita empresas.",
    ...(ja.length
      ? [`- Já tenho estas, NÃO coloque de novo: ${ja.join("; ")}.`]
      : []),
    "",
    `Responda SÓ com uma tabela, sem texto antes nem depois, com exatamente estas colunas, nesta ordem: ${COLUNAS_PADRAO.join(" | ")}`,
    `Na coluna Nicho escreva sempre "${nicho}" e na coluna Cidade escreva sempre a cidade.`,
  ].join("\n");
}

export type LinhaLida = {
  empresa: string;
  nicho: string;
  cidade: string;
  bairro: string;
  whatsapp: string;
  instagram: string;
  site: string;
  porque: string;
  responsavel: string;
  /** Problemas que não impedem salvar (ex.: sem WhatsApp, parece telefone fixo). */
  avisos: string[];
};

type Campo = keyof Omit<LinhaLida, "avisos"> | "cidadebairro" | "ignorar";

const tirarAcento = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9/ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Qual informação é cada coluna, pelo nome do cabeçalho (null = não reconhecido). */
export function campoDoCabecalho(h: string): Campo | null {
  const t = tirarAcento(h);
  if (!t) return null;
  if (
    /(cidade|municipio).*(bairro|regiao)|(bairro|regiao).*(cidade|municipio)|^localizacao$|^endereco$|^local$/.test(
      t,
    )
  )
    return "cidadebairro";
  if (
    /^(por que|porque|por q|motivo|motivos|justificativa|razao|why|observacao|observacoes|obs|diferencial|criterio)/.test(
      t,
    )
  )
    return "porque";
  if (
    /^(nome|empresa|estabelecimento|negocio|lugar|razao social|nome fantasia|clinica|loja)$/.test(
      t,
    )
  )
    return "empresa";
  if (/^(nicho|segmento|area|categoria|ramo|tipo)$/.test(t)) return "nicho";
  if (/^(cidade|municipio)$/.test(t)) return "cidade";
  if (/^(bairro|regiao|zona)$/.test(t)) return "bairro";
  if (/whats|zap|celular|telefone|fone|numero|contato tel/.test(t))
    return "whatsapp";
  if (/insta|^ig$/.test(t)) return "instagram";
  if (/^(site|website|link|url)$/.test(t)) return "site";
  if (/^(dono|responsavel|contato|pessoa|decisor)$/.test(t))
    return "responsavel";
  if (/^(avaliacoes|nota|estrelas|rating|#|n|no|item)$/.test(t))
    return "ignorar";
  return null;
}

function separarCelulas(
  linha: string,
  sep: "tab" | "pipe" | "pontovirgula" | "espacos",
) {
  if (sep === "tab") return linha.split("\t").map((c) => c.trim());
  if (sep === "pipe")
    return linha
      .replace(/^\s*\|/, "")
      .replace(/\|\s*$/, "")
      .split("|")
      .map((c) => c.trim());
  if (sep === "pontovirgula") return linha.split(";").map((c) => c.trim());
  return linha.split(/\s{2,}/).map((c) => c.trim());
}

/** "15 99821-2326" → "15998212326" e os avisos (sem número, fixo, curto). */
export function lerWhatsapp(v: string): {
  digitos: string;
  aviso: string | null;
} {
  let d = v.replace(/\D/g, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  if (d.startsWith("0") && d.length >= 11) d = d.slice(1);
  if (!d) return { digitos: "", aviso: "sem WhatsApp" };
  if (d.length < 10 || d.length > 11)
    return { digitos: d, aviso: "número estranho (confira o DDD)" };
  if (d.length === 10 && /^[2-5]/.test(d[2]))
    return { digitos: d, aviso: "parece telefone fixo" };
  return { digitos: d, aviso: null };
}

/** Lê a tabela colada e devolve as linhas padronizadas. */
export function lerTabelaColada(
  texto: string,
  padrao: { nicho?: string; cidade?: string } = {},
): LinhaLida[] {
  const linhas = texto
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(/^```.*$/, ""))
    .filter((l) => l.trim() && !/^\s*\|?\s*:?-{2,}/.test(l)); // tira a linha |---|---| das tabelas
  if (!linhas.length) return [];
  const sep = linhas.some((l) => l.includes("\t"))
    ? "tab"
    : linhas.filter((l) => l.includes("|")).length >= linhas.length / 2
      ? "pipe"
      : linhas.some((l) => l.includes(";"))
        ? "pontovirgula"
        : "espacos";
  const celulas = linhas.map((l) => separarCelulas(l, sep));

  // cabeçalho: a 1ª linha, se ela tiver pelo menos um nome de coluna conhecido
  const primeira = celulas[0];
  const conhecidos = primeira.map(campoDoCabecalho);
  const temCabecalho =
    conhecidos.filter((c) => c && c !== "ignorar").length >= 1 &&
    !primeira.some(
      (c) =>
        /\d{4,}/.test(c.replace(/\D/g, "")) && c.replace(/\D/g, "").length >= 8,
    );
  let mapa: (Campo | null)[];
  let nichoDoCabecalho = "";
  if (temCabecalho) {
    mapa = conhecidos;
    // coluna sem nome conhecido e ainda não há coluna de nome: é o nome, e o cabeçalho é o nicho ("Barbearia")
    if (!mapa.includes("empresa")) {
      const i = mapa.findIndex((c) => c === null);
      if (i >= 0) {
        mapa[i] = "empresa";
        nichoDoCabecalho = primeira[i].trim();
      }
    }
  } else {
    // sem cabeçalho: a ordem do nosso prompt
    mapa = [
      "empresa",
      "nicho",
      "cidade",
      "bairro",
      "whatsapp",
      "instagram",
      "porque",
    ];
  }
  const corpo = temCabecalho ? celulas.slice(1) : celulas;

  const vistos = new Set<string>();
  const saida: LinhaLida[] = [];
  for (const cs of corpo) {
    const l: LinhaLida = {
      empresa: "",
      nicho: "",
      cidade: "",
      bairro: "",
      whatsapp: "",
      instagram: "",
      site: "",
      porque: "",
      responsavel: "",
      avisos: [],
    };
    cs.forEach((v, i) => {
      const campo = mapa[i];
      const valor = v.replace(/\*\*/g, "").trim();
      if (!campo || campo === "ignorar" || !valor || /^[-–—]$/.test(valor))
        return;
      if (campo === "cidadebairro") {
        const [c, ...b] = valor.split(/\s*[,/–—]\s*|\s+-\s+/);
        l.cidade ||= c?.trim() ?? "";
        l.bairro ||= b.join(", ").trim();
      } else if (campo === "porque" && l.porque)
        l.porque = `${l.porque}; ${valor}`;
      else l[campo] = valor;
    });
    if (!l.empresa) continue;
    l.nicho ||= nichoDoCabecalho || padrao.nicho?.trim() || "";
    l.cidade ||= padrao.cidade?.trim() || "";
    if (l.instagram && !/^https?:/i.test(l.instagram))
      l.instagram = `@${l.instagram
        .replace(/^@/, "")
        .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "")
        .replace(/\/.*$/, "")}`;
    const w = lerWhatsapp(l.whatsapp);
    l.whatsapp = w.digitos;
    if (w.aviso) l.avisos.push(w.aviso);
    const chave = l.whatsapp.slice(-9) || l.empresa.toLowerCase();
    if (vistos.has(chave)) continue; // a IA repetiu
    vistos.add(chave);
    saida.push(l);
  }
  return saida;
}

/** "15998212326" → "(15) 99821-2326" (só para mostrar). */
export function foneBonito(d: string) {
  if (d.length === 11)
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10)
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}
