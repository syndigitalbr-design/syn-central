import type { Db } from "@/db";
import { contarContatos, listarContatos, PAGINA_CONTATOS, type Dono } from "./conversas";
import { haQuanto } from "./formato";
import { ehGrupo, nomeDoContato } from "./nome-contato";

/**
 * Lista de Conversas em blocos de 30 (23/12/2026, pedido do Matheus: "descer uns 2000, carregar tudo e
 * cair o site por falta de memória"). Cada bloco é lido sozinho; a tela só guarda os que estão à vista
 * (src/components/conversas/lista-conversas.tsx). A linha já vem pronta e curta, sem a mensagem inteira.
 */
export type LinhaConversa = {
  id: string;
  nome: string;
  foto: string | null;
  icone: "grupo" | "pessoa" | null;
  ha: string | null;
  quem: string | null;
  texto: string;
  esperando: boolean;
  parada: boolean;
  desligada: boolean;
};

const QUEM = { ia: "IA", humano: "Humano" } as const;

export function linhaDaConversa(c: Awaited<ReturnType<typeof listarContatos>>[number], agora: Date): LinhaConversa {
  return {
    id: c.id,
    nome: nomeDoContato(c),
    foto: c.foto,
    icone: ehGrupo(c.telefone) ? "grupo" : c.nome ? null : "pessoa",
    ha: c.ultimaEm ? haQuanto(c.ultimaEm, agora) : null,
    quem: c.ultimaOrigem && c.ultimaOrigem !== "paciente" ? QUEM[c.ultimaOrigem] : null,
    texto: (c.ultimoTexto ?? "Sem mensagens").slice(0, 160),
    esperando: c.transferida,
    parada: c.iaLigada && !!c.pausadaAte && c.pausadaAte > agora,
    desligada: !c.iaLigada,
  };
}

/** Um bloco de 30 (0 = as mais recentes), com ou sem busca, e quantas conversas existem ao todo. */
export async function blocoDeConversas(db: Db, dono: Dono, o: { so?: "contatos" | "grupos"; bloco: number; busca?: string }, agora = new Date()) {
  const [lista, total] = await Promise.all([
    listarContatos(db, dono, PAGINA_CONTATOS, { so: o.so, pular: o.bloco * PAGINA_CONTATOS, busca: o.busca }),
    contarContatos(db, dono, o.so, o.busca),
  ]);
  return { linhas: lista.map((c) => linhaDaConversa(c, agora)), total };
}
