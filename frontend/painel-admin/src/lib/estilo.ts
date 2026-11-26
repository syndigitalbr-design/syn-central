import type { Db } from "@/db";

/**
 * ESTILO DE VISUAL (fixo desde 26/11/2026): o admin usa sempre o "cartoon" (o original) e o
 * painel do cliente sempre o "syn" (o layout azul-marinho). A escolha de estilos no admin foi
 * retirada a pedido do Matheus ("vamos manter o padrão"). O CSS fica em globals.css
 * ([data-estilo="..."]). As funções continuam recebendo o banco para não mudar quem chama.
 */
export type Estilo = "cartoon" | "syn";

export async function estiloAdmin(_db?: Db): Promise<Estilo> {
  return "cartoon";
}

export async function estiloPadraoClientes(_db?: Db): Promise<Estilo> {
  return "syn";
}

export async function estiloCliente(_db?: Db, _clinicaId?: string): Promise<{ estilo: Estilo }> {
  return { estilo: "syn" };
}
