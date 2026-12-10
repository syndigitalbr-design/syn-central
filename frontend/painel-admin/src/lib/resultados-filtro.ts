import { ATALHOS, hojeBrasilia, lerPeriodo, periodoAnterior, periodoDoAtalho, type Atalho, type Periodo } from "./periodo";
import type { LinhaResultado } from "./resultados-clientes";

/**
 * FILTROS do Dashboard → Resultados (10/12/2026, pedido do Matheus: "filtrar melhor, datas mais
 * fácil, todos"). Lê a URL e devolve o período, os filtros e a ordem; filtra e ordena as linhas.
 */
export const ATALHOS_RESULTADOS: [string, string][] = [["hoje", "Hoje"], ["ontem", "Ontem"], ...ATALHOS.filter(([k]) => k !== "hoje").map(([k, t]) => [k, t] as [string, string]), ["tudo", "Tudo"]];
export const COLUNAS = ["nome", "recebidas", "respostasIa", "contatos", "semHumano", "pediuPessoa", "agendados", "followups", "horas", "custoUsdMicro"] as const;
export type Coluna = (typeof COLUNAS)[number];
export const SITUACOES = [
  ["", "Todas as situações"],
  ["ativa", "Ativos"],
  ["implantacao", "Em implantação"],
  ["pausada", "Pausados"],
] as const;

export type FiltroResultados = {
  atalho: string | null; // null = datas escolhidas
  periodo: Periodo | null; // null = tudo
  anterior: Periodo | null;
  cliente: string;
  situacao: string;
  busca: string;
  soMovimento: boolean;
  ordem: Coluna;
  dir: "asc" | "desc";
};

const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const DIA_MS = 86_400_000;

function periodoDoAtalhoResultados(atalho: string, hoje: string): Periodo | null {
  if (atalho === "tudo") return null;
  if (atalho === "ontem") {
    const ontem = new Date(new Date(`${hoje}T00:00:00Z`).getTime() - DIA_MS).toISOString().slice(0, 10);
    return { de: ontem, ate: ontem };
  }
  return periodoDoAtalho(atalho as Atalho, hoje);
}

export function lerFiltroResultados(sp: Record<string, string | string[] | undefined>, agora = new Date()): FiltroResultados {
  const hoje = hojeBrasilia(agora);
  let atalho: string | null = txt(sp.p);
  if (!ATALHOS_RESULTADOS.some(([k]) => k === atalho)) atalho = "mes";
  let periodo = periodoDoAtalhoResultados(atalho, hoje);
  // datas escolhidas: valem quando são diferentes do atalho (o formulário manda as duas coisas)
  const escolhido = lerPeriodo(sp.de, sp.ate);
  // compatível com o endereço antigo ?mes=AAAA-MM
  const mes = txt(sp.mes);
  if (escolhido && (!txt(sp.p) || escolhido.de !== periodo?.de || escolhido.ate !== periodo?.ate)) {
    atalho = null;
    periodo = escolhido;
  } else if (/^\d{4}-\d{2}$/.test(mes) && !txt(sp.p)) {
    const [a, m] = mes.split("-").map(Number);
    atalho = null;
    periodo = { de: `${mes}-01`, ate: new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10) };
  }
  const ordem = (COLUNAS as readonly string[]).includes(txt(sp.ordem)) ? (txt(sp.ordem) as Coluna) : "recebidas";
  return {
    atalho,
    periodo,
    anterior: periodo ? periodoAnterior(periodo) : null,
    cliente: txt(sp.cliente),
    situacao: SITUACOES.some(([k]) => k === txt(sp.situacao)) ? txt(sp.situacao) : "",
    busca: txt(sp.busca).slice(0, 60),
    soMovimento: sp.mov === "1",
    ordem,
    dir: sp.dir === "asc" || (sp.dir !== "desc" && ordem === "nome") ? "asc" : "desc",
  };
}

/** Período em datas de verdade (início e fim do dia em Brasília) para a consulta. */
export function intervaloDe(p: Periodo | null): [Date, Date] {
  if (!p) return [new Date(Date.UTC(2020, 0, 1)), new Date(Date.UTC(2100, 0, 1))];
  const off = 3 * 3600_000;
  return [new Date(new Date(`${p.de}T00:00:00Z`).getTime() + off), new Date(new Date(`${p.ate}T00:00:00Z`).getTime() + DIA_MS + off)];
}

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function filtrarResultados(linhas: LinhaResultado[], f: FiltroResultados): LinhaResultado[] {
  const busca = semAcento(f.busca);
  const lista = linhas.filter(
    (l) =>
      (!f.cliente || l.id === f.cliente) &&
      (!f.situacao || l.status === f.situacao) &&
      (!busca || semAcento(l.nome).includes(busca)) &&
      (!f.soMovimento || l.recebidas + l.respostasIa + l.followups > 0),
  );
  const sinal = f.dir === "asc" ? 1 : -1;
  return lista.sort((a, b) => {
    const x = a[f.ordem];
    const y = b[f.ordem];
    const c = typeof x === "string" ? x.localeCompare(String(y), "pt-BR") : Number(x) - Number(y);
    return c * sinal || a.nome.localeCompare(b.nome, "pt-BR");
  });
}
