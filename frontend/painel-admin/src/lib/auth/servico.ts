import { createHash, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { admins, sessoes } from "@/db/schema";
import type { Db } from "@/db";
import { registrarAuditoria } from "@/lib/auditoria";
import { env } from "@/lib/env";
import { decifrar } from "@/lib/seguranca/cripto";
import { hashSenha, verificarSenha } from "@/lib/seguranca/senha";
import { verificarTotp } from "@/lib/seguranca/totp";
import { normalizarEmail } from "./admins";

const MAX_FALHAS = 5;
const BLOQUEIO_MS = 15 * 60_000;
const PRAZO_2FA_MS = 5 * 60_000;

export type AdminLogado = { id: string; nome: string; email: string; fotoUrl: string | null };

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
const novoToken = () => randomBytes(32).toString("base64url");

// hash "falso" para gastar o mesmo tempo quando o e-mail não existe
let hashFalso: Promise<string> | undefined;

async function registrarFalha(db: Db, adminId: string, falhas: number, agora: Date) {
  const bloquear = falhas + 1 >= MAX_FALHAS;
  await db
    .update(admins)
    .set(
      bloquear
        ? { falhasLogin: 0, bloqueadoAte: new Date(agora.getTime() + BLOQUEIO_MS) }
        : { falhasLogin: falhas + 1 },
    )
    .where(eq(admins.id, adminId));
  return bloquear;
}

/** Etapa 1: e-mail e senha. Se der certo, devolve um token temporário para a etapa do código. */
export async function entrarComSenha(
  db: Db,
  email: string,
  senha: string,
  agora: Date,
): Promise<{ ok: true; pendente2fa: string } | { ok: false; motivo: "invalido" | "bloqueado" }> {
  const alvo = normalizarEmail(email);
  const [a] = await db.select().from(admins).where(eq(admins.email, alvo));

  if (!a) {
    hashFalso ??= hashSenha(randomBytes(16).toString("hex"));
    await verificarSenha(senha, await hashFalso);
    await registrarAuditoria(db, { adminId: null, acao: "login.senha", alvo, sucesso: false });
    return { ok: false, motivo: "invalido" };
  }

  if (a.bloqueadoAte && a.bloqueadoAte > agora) {
    await registrarAuditoria(db, {
      adminId: a.id, acao: "login.senha", alvo, depois: { bloqueado: true }, sucesso: false,
    });
    return { ok: false, motivo: "bloqueado" };
  }

  if (!(await verificarSenha(senha, a.senhaHash))) {
    const bloqueou = await registrarFalha(db, a.id, a.falhasLogin, agora);
    await registrarAuditoria(db, { adminId: a.id, acao: "login.senha", alvo, sucesso: false });
    return { ok: false, motivo: bloqueou ? "bloqueado" : "invalido" };
  }

  const token = novoToken();
  await db.insert(sessoes).values({
    adminId: a.id, tokenHash: hashToken(token), etapa: "2fa", criadaEm: agora, ultimoUso: agora,
  });
  await registrarAuditoria(db, { adminId: a.id, acao: "login.senha", alvo, sucesso: true });
  return { ok: true, pendente2fa: token };
}

/** Etapa 2: código de 6 dígitos do app autenticador. Devolve o token da sessão. */
export async function confirmar2fa(
  db: Db,
  pendente: string,
  codigo: string,
  agora: Date,
): Promise<{ ok: true; token: string } | { ok: false }> {
  const [s] = await db
    .select()
    .from(sessoes)
    .where(and(eq(sessoes.tokenHash, hashToken(pendente)), eq(sessoes.etapa, "2fa")));
  if (!s) return { ok: false };

  const [a] = await db.select().from(admins).where(eq(admins.id, s.adminId));
  const expirou = agora.getTime() - s.criadaEm.getTime() > PRAZO_2FA_MS;
  const bloqueado = !!a.bloqueadoAte && a.bloqueadoAte > agora;
  if (expirou || bloqueado) {
    await db.delete(sessoes).where(eq(sessoes.id, s.id));
    await registrarAuditoria(db, {
      adminId: a.id, acao: "login.2fa", alvo: a.email,
      depois: { motivo: expirou ? "expirou" : "bloqueado" }, sucesso: false,
    });
    return { ok: false };
  }

  const contador = verificarTotp(decifrar(a.totpSegredoCifrado), codigo.trim(), agora.getTime());
  if (contador === null || contador <= a.ultimoTotpContador) {
    const bloqueou = await registrarFalha(db, a.id, a.falhasLogin, agora);
    if (bloqueou) await db.delete(sessoes).where(eq(sessoes.id, s.id));
    await registrarAuditoria(db, {
      adminId: a.id, acao: "login.2fa", alvo: a.email,
      depois: contador !== null ? { motivo: "codigo_reutilizado" } : null, sucesso: false,
    });
    return { ok: false };
  }

  const token = novoToken();
  await db.transaction(async (tx) => {
    await tx
      .update(admins)
      .set({ ultimoTotpContador: contador, falhasLogin: 0, bloqueadoAte: null })
      .where(eq(admins.id, a.id));
    await tx.delete(sessoes).where(eq(sessoes.id, s.id));
    await tx.insert(sessoes).values({
      adminId: a.id, tokenHash: hashToken(token), etapa: "ativa", criadaEm: agora, ultimoUso: agora,
    });
  });
  await registrarAuditoria(db, { adminId: a.id, acao: "login.2fa", alvo: a.email, sucesso: true });
  return { ok: true, token };
}

/** Quem está logado com este token (ou null). Cada uso renova o prazo. */
export async function sessaoAtual(
  db: Db,
  token: string,
  agora: Date,
  minutosOcioso: number = env().SESSION_IDLE_MINUTES,
  /** false = só confere, sem renovar o prazo (usado pelas atualizações automáticas da tela). */
  renovar = true,
): Promise<AdminLogado | null> {
  if (!token) return null;
  const [linha] = await db
    .select({ sessao: sessoes, admin: admins })
    .from(sessoes)
    .innerJoin(admins, eq(admins.id, sessoes.adminId))
    .where(and(eq(sessoes.tokenHash, hashToken(token)), eq(sessoes.etapa, "ativa")));
  if (!linha) return null;

  if (agora.getTime() - linha.sessao.ultimoUso.getTime() > minutosOcioso * 60_000) {
    await db.delete(sessoes).where(eq(sessoes.id, linha.sessao.id));
    return null;
  }
  if (renovar) await db.update(sessoes).set({ ultimoUso: agora }).where(eq(sessoes.id, linha.sessao.id));
  const { id, nome, email, fotoUrl } = linha.admin;
  return { id, nome, email, fotoUrl };
}

/**
 * Entrada pelo Google: o Google já confirmou a pessoa (com a verificação dele),
 * então, se o e-mail é de um admin, a sessão já nasce ativa. Guarda a foto.
 */
export async function entrarComGoogle(
  db: Db,
  perfil: { email: string; nome: string; foto: string | null },
  agora: Date,
): Promise<{ ok: true; token: string } | { ok: false; motivo: "nao_autorizado" | "bloqueado" }> {
  const alvo = normalizarEmail(perfil.email);
  const [a] = await db.select().from(admins).where(eq(admins.email, alvo));
  if (!a) {
    await registrarAuditoria(db, { adminId: null, acao: "login.google", alvo, sucesso: false });
    return { ok: false, motivo: "nao_autorizado" };
  }
  if (a.bloqueadoAte && a.bloqueadoAte > agora) {
    await registrarAuditoria(db, {
      adminId: a.id, acao: "login.google", alvo, depois: { bloqueado: true }, sucesso: false,
    });
    return { ok: false, motivo: "bloqueado" };
  }
  const token = novoToken();
  await db.transaction(async (tx) => {
    await tx.update(admins).set({ fotoUrl: perfil.foto, falhasLogin: 0 }).where(eq(admins.id, a.id));
    await tx.insert(sessoes).values({
      adminId: a.id, tokenHash: hashToken(token), etapa: "ativa", criadaEm: agora, ultimoUso: agora,
    });
  });
  await registrarAuditoria(db, { adminId: a.id, acao: "login.google", alvo, sucesso: true });
  return { ok: true, token };
}

export async function sair(db: Db, token: string): Promise<void> {
  const [s] = await db
    .delete(sessoes)
    .where(eq(sessoes.tokenHash, hashToken(token)))
    .returning({ adminId: sessoes.adminId });
  if (s) await registrarAuditoria(db, { adminId: s.adminId, acao: "logout", sucesso: true });
}
