import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { adminAtual } from "@/lib/auth/sessao";
import { conectarComCodigo, ErroGoogle } from "@/lib/integracoes/google";
import { basePublica, COOKIE_ESTADO } from "../base";

/** Volta do Google (endereço cadastrado no Google Cloud): guarda a conexão e volta para Configurações. */
export async function GET(req: NextRequest) {
  const base = basePublica(req);
  const eu = await adminAtual();
  if (!eu) return NextResponse.redirect(`${base}/entrar`);
  const q = req.nextUrl.searchParams;
  const jar = await cookies();
  const esperado = jar.get(COOKIE_ESTADO)?.value ?? "";
  jar.delete({ name: COOKIE_ESTADO, path: "/api/google" });
  const para = esperado.startsWith("syn.") ? "syn" : "pessoa";
  const voltar = para === "syn" ? "/configuracoes?aba=apis" : "/configuracoes?aba=perfil";
  const erro = (motivo: string) => NextResponse.redirect(`${base}${voltar}&google=erro&motivo=${encodeURIComponent(motivo)}`);

  if (q.get("error")) return erro(q.get("error") === "access_denied" ? "Você cancelou a conexão no Google." : `O Google respondeu: ${q.get("error")}.`);
  if (!esperado || q.get("state") !== esperado) return erro("A conexão demorou ou veio de outra aba. Tente de novo.");
  const codigo = q.get("code");
  if (!codigo) return erro("O Google não mandou o código. Tente de novo.");
  try {
    const r = await conectarComCodigo(await db(), eu.id, para, codigo, base);
    return NextResponse.redirect(`${base}${voltar}&google=ok&email=${encodeURIComponent(r.email)}${r.fotoNova ? "&foto=1" : ""}`);
  } catch (e) {
    return erro(e instanceof ErroGoogle ? e.message : "Não deu para conectar o Google.");
  }
}
