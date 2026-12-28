import type { Db } from "@/db";
import { PAGINA_CONTATOS } from "@/lib/conversas";
import { ehGrupo } from "@/lib/nome-contato";
import { numeroLegivel } from "@/lib/formato";
import { fotosDosContatos, resumoConversas, textosDasConversas, type ResumoConversa } from "./painel";

/**
 * Lista de Conversas do PAINEL DO CLIENTE em blocos de 30 (28/12/2026, a mesma lógica da lista do admin):
 * a tela recebe só o primeiro bloco e pede os outros quando aparecem. Sempre da empresa da sessão.
 */
export const FILTROS = ["todas", "nao_lidas", "ia", "equipe", "resolvidas", "antigas"] as const;
export type Filtro = (typeof FILTROS)[number];
export const lerFiltro = (v: unknown): Filtro => (FILTROS.includes(v as Filtro) ? (v as Filtro) : "todas");

const ENTRA: Record<Filtro, (c: ResumoConversa) => boolean> = {
  todas: () => true,
  nao_lidas: (c) => c.naoLidas > 0 && !c.antiga,
  ia: (c) => c.status === "ia" || c.status === "nova",
  equipe: (c) => c.status === "em_atendimento",
  resolvidas: (c) => c.status === "resolvida",
  antigas: (c) => c.antiga,
};

/** Quantas conversas em cada filtro (os números do topo da tela). */
export const contarFiltros = (resumo: ResumoConversa[]) =>
  Object.fromEntries(FILTROS.map((f) => [f, resumo.filter(ENTRA[f]).length])) as Record<Filtro, number>;

export type LinhaCliente = {
  id: string;
  nome: string;
  semNome: boolean;
  foto: string | null;
  quando: string;
  origem: "paciente" | "ia" | "humano";
  texto: string;
  naoLidas: number;
};

const FUSO = { timeZone: "America/Sao_Paulo" } as const;
const dia = (d: Date) => d.toLocaleDateString("pt-BR", { ...FUSO, day: "2-digit", month: "2-digit", year: "numeric" });
/** Hoje: a hora; outro dia: "05/12". */
const quando = (d: Date, agora: Date) =>
  dia(d) === dia(agora) ? d.toLocaleTimeString("pt-BR", { ...FUSO, hour: "2-digit", minute: "2-digit" }) : dia(d).slice(0, 5);

/** Um bloco de 30 do resumo já lido, com o texto e a foto só dessas linhas. */
export async function linhasDoBloco(db: Db, clinicaId: string, resumo: ResumoConversa[], o: { filtro: Filtro; bloco: number }, agora = new Date()) {
  const doFiltro = resumo.filter(ENTRA[o.filtro]);
  const pagina = doFiltro.slice(o.bloco * PAGINA_CONTATOS, (o.bloco + 1) * PAGINA_CONTATOS);
  const [textos, fotos] = await Promise.all([textosDasConversas(db, pagina), fotosDosContatos(db, clinicaId, pagina.map((c) => c.id))]);
  const linhas = pagina.map((c): LinhaCliente => {
    const nome = (c.grupoSyn ?? c.nome)?.trim();
    return {
      id: c.id,
      nome: nome || numeroLegivel(c.telefone),
      semNome: !nome && !ehGrupo(c.telefone),
      foto: fotos.get(c.id) ?? null,
      quando: quando(c.ultimaEm, agora),
      origem: c.ultimaOrigem,
      texto: textos.get(c.ultimaId) ?? "",
      naoLidas: c.naoLidas,
    };
  });
  return { linhas, total: doFiltro.length };
}

/** O que a tela pede ao rolar ou ao buscar. */
export async function blocoDoCliente(db: Db, clinicaId: string, o: { filtro: Filtro; bloco: number; busca?: string }, agora = new Date()) {
  return linhasDoBloco(db, clinicaId, await resumoConversas(db, clinicaId, o.busca, agora), o, agora);
}
