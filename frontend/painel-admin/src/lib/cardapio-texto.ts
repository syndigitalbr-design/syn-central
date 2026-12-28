/**
 * O que a IA não conseguiu ler no cardápio (28/12/2026): onde está e como corrigir. Sem banco, para a
 * própria tela usar. A leitura escreve "[ilegível]" ou "[ilegível: o que falta e por quê]".
 */
const MARCA = /\[ileg[ií]vel(?::\s*([^\]]*))?\]/i;
const limpa = (l: string) => l.replace(/^[#\s*-]+/, "").replace(/\*\*/g, "").trim();

export type Ilegivel = {
  /** Linha do texto (a partir de 0). */
  linha: number;
  texto: string;
  pagina: number | null;
  /** "Página 4: Porções › Fritas" */
  onde: string;
  motivo: string | null;
  antes: string | null;
  depois: string | null;
};

export function acharIlegiveis(texto: string): Ilegivel[] {
  const linhas = texto.split("\n");
  const item = (de: number, passo: 1 | -1) => {
    for (let i = de + passo; i >= 0 && i < linhas.length; i += passo) {
      if (/^\s*#/.test(linhas[i])) return null;
      if (linhas[i].trim()) return limpa(linhas[i]);
    }
    return null;
  };
  let pagina: number | null = null;
  let titulo = "";
  let secao = "";
  const achados: Ilegivel[] = [];
  linhas.forEach((l, linha) => {
    const p = l.match(/^[#\s*]*p[aá]gina\s+(\d+)/i);
    if (p) [pagina, titulo, secao] = [Number(p[1]), limpa(l), ""];
    else if (/^\s*#/.test(l)) secao = limpa(l);
    const m = l.match(MARCA);
    if (m) achados.push({ linha, texto: limpa(l), pagina, onde: [titulo, secao].filter(Boolean).join(" › "), motivo: m[1]?.trim() || null, antes: item(linha, -1), depois: item(linha, 1) });
  });
  return achados;
}

/** Troca a primeira parte ilegível daquela linha pelo que a pessoa escreveu; `null` tira a linha inteira. */
export function corrigirIlegivel(texto: string, linha: number, certo: string | null) {
  const linhas = texto.split("\n");
  if (certo === null) linhas.splice(linha, 1);
  else linhas[linha] = linhas[linha].replace(MARCA, () => certo.trim());
  return linhas.join("\n");
}
