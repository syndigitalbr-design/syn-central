import { cookies } from "next/headers";
import { db } from "@/db";
import { marcarPresenca, quemEstaOnline } from "@/lib/auth/presenca";
import { adminAtualSemRenovar, COOKIE_SESSAO } from "@/lib/auth/sessao";

/** A tela avisa "estou aqui" e recebe quem mais está online. Não renova o login. */
export async function POST() {
  const eu = await adminAtualSemRenovar();
  if (!eu) return Response.json({ erro: "Sessão expirada." }, { status: 401 });
  const token = (await cookies()).get(COOKIE_SESSAO)?.value ?? "";
  const banco = await db();
  const agora = new Date();
  await marcarPresenca(banco, token, agora);
  const online = await quemEstaOnline(banco, agora);
  return Response.json(
    { eu: eu.id, online: online.map(({ id, nome, fotoUrl, aparelhos }) => ({ id, nome, fotoUrl, aparelhos })) },
    { headers: { "cache-control": "no-store" } },
  );
}
