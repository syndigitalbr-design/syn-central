// Monta o aviso de "painel atualizado" que o GitHub Actions manda para o n8n (WF 08),
// que repassa um resumo no WhatsApp dos sócios.
//
// O resumo vem das linhas que ESTE push acrescentou no docs/CHANGELOG.md (frases curtas, sem
// marcação). Se o push não mexeu no CHANGELOG, usa a primeira linha de cada commit.
//
// Variáveis (o Actions preenche): ANTES (commit antes do push), DEPOIS (commit novo),
// TESTES ("155 de 155"), AUTOR, LINK, COMMITS (lista de commits do push, em JSON).
// Uso local para conferir sem enviar nada:  ANTES=HEAD~1 DEPOIS=HEAD node .github/scripts/aviso-atualizacao.mjs
import { execFileSync } from "node:child_process";

const MAX_ITENS = 8;
/** Endereço do painel: vai como última linha do resumo e no campo "painel". */
const PAINEL = "https://admin.syngroup.online";
const MAX_LETRAS = 160;
const ZERO = /^0+$/;

const git = (...args) => {
  try {
    return execFileSync("git", args, { encoding: "utf8" });
  } catch {
    return "";
  }
};

/** Tira a marcação do Markdown e encurta para uma frase. */
export function frasear(texto) {
  let t = texto
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  // "painel — Texto" → "Texto" (a área fica de fora: o grupo já sabe que é o painel)
  t = t.replace(/^[\p{L}\d/ ()–-]{2,60} — /u, "");
  // o link vai no fim, separado (linkDoItem): tira "Link: …" / "(link: …)" e endereços soltos da frase
  t = t
    .replace(/\s*\(\s*[Ll]ink:[^)]*\)/g, "")
    .replace(/\s*\b[Ll]ink:\s*https:\/\/.*?(?:\.(?=\s)|$)/g, "")
    .replace(/\s*https:\/\/\S+/g, "")
    .trim();
  // primeira frase
  const fim = t.search(/\.\s/);
  if (fim > 20) t = t.slice(0, fim + 1);
  if (t.length > MAX_LETRAS) t = `${t.slice(0, MAX_LETRAS - 1).replace(/\s+\S*$/, "")}…`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Link direto da tela (11/12/2026, pedido do Matheus: "deeplink de tudo"): o primeiro endereço do item
 * no site, no admin ou no painel do cliente (https://syngroup.online, https://admin.syngroup.online/…,
 * https://clientes.syngroup.online/…). Sem link no item, null.
 */
const LINK = /https:\/\/(?:(?:admin|clientes|www)\.)?syngroup\.online(?:\/[^\s)`*,;]*)?/;
export function linkDoItem(texto) {
  const m = texto.match(LINK);
  return m ? m[0].replace(/[.:]+$/, "") : null;
}

/** Itens novos do CHANGELOG entre dois commits (cada "- " acrescentado, com as linhas seguintes). */
export function itensNovosDoChangelog(diff) {
  const itens = [];
  // item que já existia e só foi corrigido (ex.: o link virou endereço completo) não é mudança nova:
  // a frase que vai para o WhatsApp (sem links) já estava lá
  const semLink = (t) => frasear(t.replace(/https:\/\//g, "")).replace(/\s+/g, " ").trim();
  const removidos = new Set(
    diff
      .split("\n")
      .filter((l) => l.startsWith("-- "))
      .map((l) => semLink(l.slice(3))),
  );
  for (const linha of diff.split("\n")) {
    if (!linha.startsWith("+") || linha.startsWith("+++")) continue;
    const texto = linha.slice(1);
    if (/^- /.test(texto)) itens.push(texto.slice(2));
    else if (/^\s{2,}\S/.test(texto) && itens.length) itens[itens.length - 1] += ` ${texto.trim()}`;
  }
  for (let i = itens.length - 1; i >= 0; i--) if (removidos.has(semLink(itens[i]))) itens.splice(i, 1);
  // a frase de cada mudança leva o link direto da tela, quando o item tem
  return itens
    .map((i) => {
      const f = frasear(i);
      const l = linkDoItem(i);
      return f && l ? `${f} 👉 ${l}` : f;
    })
    .filter(Boolean);
}

export function resumoDosCommits(commitsJson) {
  let commits = [];
  try {
    commits = JSON.parse(commitsJson || "[]");
  } catch {
    // sem lista
  }
  return commits
    .map((c) => String(c?.message ?? "").split("\n")[0])
    .filter((m) => m && !/^Merge /.test(m))
    .map((m) => frasear(m.replace(/^[a-z]+(\([^)]*\))?!?:\s*/i, ""))); // tira "feat(painel): "
}

function montar() {
  const antes = process.env.ANTES ?? "";
  const depois = process.env.DEPOIS || "HEAD";
  let resumo = [];
  if (antes && !ZERO.test(antes)) {
    resumo = itensNovosDoChangelog(git("diff", "-U0", antes, depois, "--", "docs/CHANGELOG.md"));
  }
  if (resumo.length === 0) resumo = resumoDosCommits(process.env.COMMITS);
  if (resumo.length === 0) {
    const ultima = git("log", "-1", "--format=%s", depois).trim();
    if (ultima) resumo = resumoDosCommits(JSON.stringify([{ message: ultima }]));
  }
  if (resumo.length > MAX_ITENS) resumo = [...resumo.slice(0, MAX_ITENS), `E mais ${resumo.length - MAX_ITENS} mudanças.`];

  const agora = new Date();
  const fuso = -3 * 60; // horário de Brasília
  const local = new Date(agora.getTime() + fuso * 60_000).toISOString().replace(/\.\d{3}Z$/, "-03:00");

  return {
    versao: process.env.VERSAO || git("rev-parse", depois).trim(),
    data: local,
    autor: process.env.AUTOR || git("log", "-1", "--format=%an", depois).trim(),
    // a última linha leva o sócio direto para conferir (funciona sem mudar nada no n8n)
    // sem link próprio em nenhum item, vai o endereço do admin no fim
    resumo: [
      ...(resumo.length ? resumo : ["O painel foi atualizado."]),
      ...(resumo.some((r) => r.includes("👉 https://")) ? [] : [`Confira aqui: ${PAINEL}`]),
    ],
    testes: process.env.TESTES || "não informado",
    status: "sucesso",
    link: process.env.LINK || "",
    painel: PAINEL,
  };
}

// rodando direto (não importado por um teste): imprime o JSON
if (process.argv[1]?.endsWith("aviso-atualizacao.mjs")) {
  process.stdout.write(JSON.stringify(montar()));
}
