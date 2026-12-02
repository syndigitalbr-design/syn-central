import { createHash, randomBytes } from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import { admins, sessoes } from "@/db/schema";
import type { Db } from "@/db";
import { registrarAuditoria } from "@/lib/auditoria";
import { env } from "@/lib/env";
import { hashSenha, verificarSenha } from "@/lib/seguranca/senha";
import { normalizarEmail, SENHA_MINIMA } from "./admins";

const MAX_FALHAS = 5;
const BLOQUEIO_MS = 15 * 60_000;

export type AdminLogado = { id: string; nome: string; email: string; fotoUrl: string | null; papel: "total" | "leitura"; areasBloqueadas: string[] };

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
const novoToken = () => randomBytes(32).toString("base64url");

// hash "falso" para gastar o mesmo tempo quando o e-mail não existe
let hashFalso: Promise<string> | undefined;

/**
 * Soma o erro NO BANCO (AUDITORIA 27/11/2026): antes lia o número, somava 1 e gravava; várias
 * tentativas ao mesmo tempo liam o mesmo número e passavam do limite de 5.
 */
async function registrarFalha(db: Db, adminId: string, agora: Date) {
  const [r] = await db
    .update(admins)
    .set({ falhasLogin: sql`${admins.falhasLogin} + 1` })
    .where(eq(admins.id, adminId))
    .returning({ falhas: admins.falhasLogin });
  const bloquear = (r?.falhas ?? 0) >= MAX_FALHAS;
  if (bloquear) {
    await db.update(admins).set({ falhasLogin: 0, bloqueadoAte: new Date(agora.getTime() + BLOQUEIO_MS) }).where(eq(admins.id, adminId));
  }
  return bloquear;
}

/**
 * Login com e-mail e senha. Se der certo, devolve o token da sessão.
 * 5 senhas erradas seguidas bloqueiam por 15 minutos.
 */
export async function entrarComSenha(
  db: Db,
  email: string,
  senha: string,
  agora: Date,
): Promise<{ ok: true; token: string } | { ok: false; motivo: "invalido" | "bloqueado" }> {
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
    const bloqueou = await registrarFalha(db, a.id, agora);
    await registrarAuditoria(db, { adminId: a.id, acao: "login.senha", alvo, sucesso: false });
    return { ok: false, motivo: bloqueou ? "bloqueado" : "invalido" };
  }

  const token = novoToken();
  await db.transaction(async (tx) => {
    await tx.update(admins).set({ falhasLogin: 0, bloqueadoAte: null }).where(eq(admins.id, a.id));
    await tx.insert(sessoes).values({
      adminId: a.id, tokenHash: hashToken(token), etapa: "ativa", criadaEm: agora, ultimoUso: agora,
    });
  });
  await registrarAuditoria(db, { adminId: a.id, acao: "login.senha", alvo, sucesso: true });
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
  // só grava o "último uso" se passou mais de 1 min (menos escrita no banco = mais rápido)
  if (renovar && agora.getTime() - linha.sessao.ultimoUso.getTime() > 60_000) {
    await db.update(sessoes).set({ ultimoUso: agora }).where(eq(sessoes.id, linha.sessao.id));
  }
  const { id, nome, email, fotoUrl, papel, areasBloqueadas } = linha.admin;
  // o dono nunca fica só leitura nem com área bloqueada (proteção extra, além da tela)
  const { ehDono } = await import("./acessos");
  return { id, nome, email, fotoUrl, papel: ehDono(email) ? "total" : papel, areasBloqueadas: ehDono(email) ? [] : (areasBloqueadas ?? []) };
}

export async function sair(db: Db, token: string): Promise<void> {
  const [s] = await db
    .delete(sessoes)
    .where(eq(sessoes.tokenHash, hashToken(token)))
    .returning({ adminId: sessoes.adminId });
  if (s) await registrarAuditoria(db, { adminId: s.adminId, acao: "logout", sucesso: true });
}

/** Troca a senha (exige a atual) e encerra as outras sessões abertas. */
export async function trocarSenha(
  db: Db,
  adminId: string,
  tokenAtual: string,
  atual: string,
  nova: string,
): Promise<void> {
  const [a] = await db.select().from(admins).where(eq(admins.id, adminId));
  if (!a) throw new Error("Conta não encontrada.");
  const { ehDono } = await import("./acessos");
  if (ehDono(a.email)) {
    throw new Error("A senha do dono não muda pelo site, por segurança. Ela só é trocada pelo terminal do servidor.");
  }
  if (!(await verificarSenha(atual, a.senhaHash))) {
    await registrarAuditoria(db, { adminId, acao: "senha.trocar", sucesso: false });
    throw new Error("A senha atual está errada.");
  }
  if (nova.length < SENHA_MINIMA) throw new Error(`A nova senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`);
  await db.update(admins).set({ senhaHash: await hashSenha(nova) }).where(eq(admins.id, adminId));
  await db
    .delete(sessoes)
    .where(and(eq(sessoes.adminId, adminId), ne(sessoes.tokenHash, hashToken(tokenAtual))));
  await registrarAuditoria(db, { adminId, acao: "senha.trocar", sucesso: true });
}

/** Nome e foto do perfil. A foto é uma imagem pequena (data URL) gerada no navegador. */
export async function atualizarPerfil(
  db: Db,
  adminId: string,
  dados: { nome: string; fotoUrl: string | null; aniversario?: string },
): Promise<void> {
  const nome = dados.nome.trim();
  if (nome.length < 2 || nome.length > 60) throw new Error("O nome precisa ter entre 2 e 60 letras.");
  const foto = dados.fotoUrl;
  if (foto !== null && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto) || foto.length > 200_000)) {
    throw new Error("Foto inválida ou grande demais.");
  }
  const aniversario = (dados.aniversario ?? "").trim();
  if (aniversario && !/^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])$/.test(aniversario)) throw new Error("Aniversário no formato DD/MM (ex.: 05/03).");
  await db.update(admins).set({ nome, fotoUrl: foto, ...(dados.aniversario !== undefined ? { aniversario } : {}) }).where(eq(admins.id, adminId));
  await registrarAuditoria(db, { adminId, acao: "perfil.atualizar", depois: { nome, foto: !!foto }, sucesso: true });
}

/** Sai de todos os outros aparelhos (mantém só esta sessão). Devolve quantas fechou. */
export async function encerrarOutrasSessoes(db: Db, adminId: string, tokenAtual: string): Promise<number> {
  const fechadas = await db
    .delete(sessoes)
    .where(and(eq(sessoes.adminId, adminId), ne(sessoes.tokenHash, hashToken(tokenAtual))))
    .returning({ id: sessoes.id });
  await registrarAuditoria(db, { adminId, acao: "sessoes.encerrar", depois: { fechadas: fechadas.length }, sucesso: true });
  return fechadas.length;
}
