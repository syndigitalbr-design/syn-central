import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { adminAtual, COOKIE_SESSAO, opcoesCookie } from "@/lib/auth/sessao";
import { ErroGoogle, urlAutorizacao, type ParaQuem } from "@/lib/integracoes/google";
import { basePublica, COOKIE_ESTADO } from "../base";

/** Começa a conexão com o Google: ?para=syn (Google da SYN, a agenda) ou ?para=pessoa (o seu Google). */
export async function GET(req: NextRequest) {
  const base = basePublica(req);
  const eu = await adminAtual();
  if (!eu) return NextResponse.redirect(`${base}/entrar`);
  const para: ParaQuem = req.nextUrl.searchParams.get("para") === "syn" ? "syn" : "pessoa";
  const voltar = para === "syn" ? "/configuracoes?aba=apis" : "/configuracoes?aba=perfil";
  if (eu.papel === "leitura") return NextResponse.redirect(`${base}${voltar}&google=erro&motivo=${encodeURIComponent("Seu acesso é só leitura.")}`);
  // regrava o cookie da sessão com SameSite=Lax (quem entrou antes de 25/11/2026 tem o antigo,
  // "strict", que não volta junto do Google e cairia no /entrar na volta)
  const jar = await cookies();
  const sessao = jar.get(COOKIE_SESSAO)?.value;
  if (sessao) jar.set(COOKIE_SESSAO, sessao, opcoesCookie());
  const estado = `${para}.${randomBytes(24).toString("hex")}`;
  try {
    const url = await urlAutorizacao(await db(), para, base, estado, para === "pessoa" ? eu.email : undefined);
    (await cookies()).set(COOKIE_ESTADO, estado, { httpOnly: true, secure: base.startsWith("https"), sameSite: "lax", path: "/api/google", maxAge: 600 });
    return NextResponse.redirect(url);
  } catch (e) {
    const motivo = e instanceof ErroGoogle ? e.message : "Não deu para começar a conexão com o Google.";
    return NextResponse.redirect(`${base}${voltar}&google=erro&motivo=${encodeURIComponent(motivo)}`);
  }
}
