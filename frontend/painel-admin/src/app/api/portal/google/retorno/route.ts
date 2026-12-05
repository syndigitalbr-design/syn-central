import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { CAMINHO_COOKIE_ESTADO, COOKIE_ESTADO_CLIENTE, conferirEstadoCliente } from "@/lib/cliente/google-estado";
import { clienteAtual } from "@/lib/cliente/sessao";
import { conectarCliente, ErroGoogle } from "@/lib/integracoes/google";
import { basePublica } from "../../../google/base";

/**
 * Volta do Google no painel do cliente (endereço cadastrado no Google Cloud:
 * https://clientes.syngroup.online/api/portal/google/retorno). Grava o Google Agenda na clínica de
 * quem está logado e volta para a Agenda do painel (03/12/2026).
 */
export async function GET(req: NextRequest) {
  const base = basePublica(req);
  const cliente = await clienteAtual();
  if (!cliente) return NextResponse.redirect(`${base}/entrar`);
  // modo admin nunca grava a conta do admin como a do cliente (04/12/2026)
  if (cliente.admin) return NextResponse.redirect(`${base}/agenda?google=erro&motivo=${encodeURIComponent("No modo admin não dá para conectar o Google do cliente.")}`);
  const q = req.nextUrl.searchParams;
  const jar = await cookies();
  const esperado = jar.get(COOKIE_ESTADO_CLIENTE)?.value;
  jar.delete({ name: COOKIE_ESTADO_CLIENTE, path: CAMINHO_COOKIE_ESTADO });
  const voltar = `${base}/agenda`;
  const erro = (motivo: string) => NextResponse.redirect(`${voltar}?google=erro&motivo=${encodeURIComponent(motivo)}`);

  if (q.get("error")) return erro(q.get("error") === "access_denied" ? "Você cancelou a conexão no Google." : `O Google respondeu: ${q.get("error")}.`);
  const problema = conferirEstadoCliente(esperado, q.get("state"), cliente.clinicaId);
  if (problema) return erro(problema);
  const codigo = q.get("code");
  if (!codigo) return erro("O Google não mandou o código. Tente de novo.");
  try {
    await conectarCliente(await db(), cliente.clinicaId, codigo, base);
    return NextResponse.redirect(`${voltar}?google=ok`);
  } catch (e) {
    return erro(e instanceof ErroGoogle ? e.message : "Não deu para conectar o Google Agenda.");
  }
}
