import { db } from "@/db";
import { mudarCardapio, verCardapio } from "@/lib/cardapio-rota";
import { clienteAtual } from "@/lib/cliente/sessao";
import { temExclusiva } from "@/lib/exclusivos";

/** O CLIENTE cuida do cardápio DELE (sempre a empresa da sessão; o navegador não escolhe). */
export async function POST(req: Request) {
  const c = await clienteAtual();
  if (!c) return Response.json({ erro: "Entre de novo no painel." }, { status: 401 });
  if (!temExclusiva(c.clinicaNome, "cardapio")) return Response.json({ erro: "A tela Cardápio não está ligada para a sua empresa." }, { status: 403 });
  return mudarCardapio(req, await db(), { adminId: null, nome: c.nome, lado: c.admin ? "admin" : "cliente" }, c.clinicaId);
}

/** Mostra o cardápio atual na tela. Só ele: o resto da base da SYN não aparece para o cliente. */
export async function GET(req: Request) {
  const c = await clienteAtual();
  if (!c) return new Response("Entre de novo no painel.", { status: 401 });
  if (!temExclusiva(c.clinicaNome, "cardapio")) return new Response("Não encontrado.", { status: 404 });
  return verCardapio(req, await db(), c.clinicaId);
}
