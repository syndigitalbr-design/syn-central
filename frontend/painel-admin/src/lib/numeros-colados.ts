/**
 * PROSPECÇÃO: COLAR NÚMEROS (03/12/2026). Pega qualquer texto colado (lista do Excel, mensagem,
 * números com ou sem DDD/+55, separados por vírgula, linha, ponto e vírgula…) e devolve os números
 * de WhatsApp do Brasil, sem repetir, prontos para virar link wa.me.
 */
export type NumeroColado = { digitos: string; bonito: string; link: string };

export function numerosDoTexto(texto: string): NumeroColado[] {
  // junta "(15) 99100-0380", "+55 15 99100 0380", "15991000380"…: tudo que parece telefone
  const candidatos = texto.match(/\+?\d[\d \t().-]{8,}\d/g) ?? [];
  const vistos = new Set<string>();
  const saida: NumeroColado[] = [];
  for (const c of candidatos) {
    let d = c.replace(/\D/g, "");
    if (d.startsWith("0")) d = d.replace(/^0+/, "");
    if (d.length === 10 || d.length === 11) d = `55${d}`;
    if (!/^55\d{10,11}$/.test(d)) continue;
    if (vistos.has(d)) continue;
    vistos.add(d);
    const ddd = d.slice(2, 4);
    const resto = d.slice(4);
    const bonito = `(${ddd}) ${resto.length === 9 ? `${resto.slice(0, 5)}-${resto.slice(5)}` : `${resto.slice(0, 4)}-${resto.slice(4)}`}`;
    saida.push({ digitos: d, bonito, link: `https://wa.me/${d}` });
  }
  return saida;
}
