import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { CAMINHO_COOKIE_ESTADO, COOKIE_ESTADO_CLIENTE, novoEstadoCliente } from "@/lib/cliente/google-estado";
import { clienteAtual } from "@/lib/cliente/sessao";
import { ErroGoogle, urlAutorizacao } from "@/lib/integracoes/google";
import { basePublica } from "../../../google/base";

/** Painel do cliente → "Conectar Google Agenda": manda o cliente para a tela de permissão do Google. */
export async function GET(req: NextRequest) {
  const base = basePublica(req);
  const cliente = await clienteAtual();
  if (!cliente) return NextResponse.redirect(`${base}/entrar`);
  // cada cliente conecta a PRÓPRIA conta (04/12/2026): no modo admin o navegador estaria com o Google
  // do admin, e a agenda do cliente viraria a do admin. Só o cliente conecta, entrando com o login dele.
  if (cliente.admin)
    return NextResponse.redirect(`${base}/agenda?google=erro&motivo=${encodeURIComponent("No modo admin não dá para conectar: o Google conectado seria o seu. Peça para o cliente entrar no painel dele e conectar a conta Google da empresa.")}`);
  const estado = novoEstadoCliente(cliente.clinicaId);
  try {
    const url = await urlAutorizacao(await db(), "cliente", base, estado);
    (await cookies()).set(COOKIE_ESTADO_CLIENTE, estado, {
      httpOnly: true,
      secure: base.startsWith("https"),
      sameSite: "lax",
      path: CAMINHO_COOKIE_ESTADO,
      maxAge: 600,
    });
    return NextResponse.redirect(url);
  } catch (e) {
    const motivo = e instanceof ErroGoogle ? e.message : "Não deu para começar a conexão com o Google.";
    return NextResponse.redirect(`${base}/agenda?google=erro&motivo=${encodeURIComponent(motivo)}`);
  }
}
