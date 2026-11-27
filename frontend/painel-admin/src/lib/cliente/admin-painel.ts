import { and, asc, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { adminsPainelCliente, clinicas, sessoesAdminPainelCliente, usuariosCliente } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { hashSenha } from "@/lib/seguranca/senha";
import { hashToken, normalizar, VALIDADE_MS } from "./auth";

/** Ele vê TODOS os clientes: senha mais longa que a de um cliente (8). Auditoria 27/11/2026. */
export const SENHA_MINIMA_ADMIN_PAINEL = 12;

/**
 * ADMINISTRADORES DO PAINEL DO CLIENTE (26/11/2026). Entram em clientes.syngroup.online com um login
 * livre (qualquer texto, até "."), escolhem um cliente e veem o painel como ele vê. Quem cria é a
 * SYN, em Configurações → Acessos. **Só existe UM** (26/11/2026): os sócios entram com o mesmo
 * login, ao mesmo tempo se quiserem (cada aparelho tem a sua sessão). A entrada e a sessão ficam em `auth.ts`.
 */

// ── no admin ──
/** Login livre: qualquer texto (até "."), sem espaço nas pontas, até 60 letras, sem repetir o e-mail de um cliente. */
async function loginValido(db: Db, bruto: string, menosId?: string) {
  const login = normalizar(bruto);
  if (!login) throw new Error("Escreva o login.");
  if (login.length > 60) throw new Error("O login pode ter no máximo 60 letras.");
  const [jaAdmin] = await db.select({ id: adminsPainelCliente.id }).from(adminsPainelCliente).where(eq(adminsPainelCliente.login, login));
  const [jaCliente] = await db.select({ id: usuariosCliente.id }).from(usuariosCliente).where(eq(usuariosCliente.email, login));
  if ((jaAdmin && jaAdmin.id !== menosId) || jaCliente) throw new Error("Esse login já existe no painel do cliente.");
  return login;
}

/** O administrador do painel do cliente (só existe um) ou null. */
export async function adminDoPainel(db: Db) {
  const [a] = await db
    .select({ id: adminsPainelCliente.id, login: adminsPainelCliente.login, nome: adminsPainelCliente.nome, ultimoLoginEm: adminsPainelCliente.ultimoLoginEm })
    .from(adminsPainelCliente)
    .orderBy(asc(adminsPainelCliente.criadoEm))
    .limit(1);
  return a ?? null;
}

export async function criarAdminPainel(db: Db, adminId: string | null, d: { nome: string; login: string; senha: string }) {
  if (await adminDoPainel(db)) {
    throw new Error("Já existe o administrador do painel do cliente. Só pode haver um (vocês dois usam o mesmo login): troque o login ou a senha dele.");
  }
  const login = await loginValido(db, d.login);
  const nome = d.nome.trim() || login;
  if (d.senha.length < SENHA_MINIMA_ADMIN_PAINEL) throw new Error(`A senha precisa de pelo menos ${SENHA_MINIMA_ADMIN_PAINEL} caracteres (ele vê todos os clientes).`);
  const [a] = await db
    .insert(adminsPainelCliente)
    .values({ login, nome, senhaHash: await hashSenha(d.senha), criadoPor: adminId })
    .returning({ id: adminsPainelCliente.id });
  await registrarAuditoria(db, { adminId, acao: "painel_cliente.admin.criar", alvo: login, sucesso: true });
  return a.id;
}

export function listarAdminsPainel(db: Db) {
  return db
    .select({ id: adminsPainelCliente.id, login: adminsPainelCliente.login, nome: adminsPainelCliente.nome, ultimoLoginEm: adminsPainelCliente.ultimoLoginEm })
    .from(adminsPainelCliente)
    .orderBy(asc(adminsPainelCliente.login));
}

async function umAdmin(db: Db, id: string) {
  const [a] = await db.select().from(adminsPainelCliente).where(eq(adminsPainelCliente.id, id));
  if (!a) throw new Error("Esse administrador não existe mais.");
  return a;
}

/** Troca o login (e o nome). Quem já está dentro continua dentro. */
export async function alterarLoginAdminPainel(db: Db, adminId: string | null, id: string, d: { login: string; nome?: string }) {
  const a = await umAdmin(db, id);
  const login = await loginValido(db, d.login, id);
  const nome = d.nome?.trim() || a.nome;
  await db.update(adminsPainelCliente).set({ login, nome }).where(eq(adminsPainelCliente.id, id));
  await registrarAuditoria(db, { adminId, acao: "painel_cliente.admin.login", alvo: `${a.login} → ${login}`, sucesso: true });
}

/** Nova senha (ele sai de todos os aparelhos). */
export async function redefinirSenhaAdminPainel(db: Db, adminId: string | null, id: string, senha: string) {
  if (senha.length < SENHA_MINIMA_ADMIN_PAINEL) throw new Error(`A senha precisa de pelo menos ${SENHA_MINIMA_ADMIN_PAINEL} caracteres (ele vê todos os clientes).`);
  const a = await umAdmin(db, id);
  await db.update(adminsPainelCliente).set({ senhaHash: await hashSenha(senha), falhasLogin: 0, bloqueadoAte: null }).where(eq(adminsPainelCliente.id, id));
  await db.delete(sessoesAdminPainelCliente).where(eq(sessoesAdminPainelCliente.adminPainelId, id));
  await registrarAuditoria(db, { adminId, acao: "painel_cliente.admin.senha", alvo: a.login, sucesso: true });
}

export async function removerAdminPainel(db: Db, adminId: string | null, id: string) {
  const a = await umAdmin(db, id);
  await db.delete(adminsPainelCliente).where(eq(adminsPainelCliente.id, id));
  await registrarAuditoria(db, { adminId, acao: "painel_cliente.admin.remover", alvo: a.login, sucesso: true });
}

/** Todos os logins de clientes, com o nome do cliente (lista central no admin). */
export function listarTodosAcessosCliente(db: Db) {
  return db
    .select({
      id: usuariosCliente.id,
      nome: usuariosCliente.nome,
      email: usuariosCliente.email,
      ultimoLoginEm: usuariosCliente.ultimoLoginEm,
      clinicaId: usuariosCliente.clinicaId,
      clinicaNome: clinicas.nome,
    })
    .from(usuariosCliente)
    .innerJoin(clinicas, eq(clinicas.id, usuariosCliente.clinicaId))
    .where(isNull(clinicas.excluidaEm))
    .orderBy(asc(clinicas.nome), asc(usuariosCliente.nome));
}

// ── no painel do cliente ──
/** O administrador desta sessão e o cliente que ele está vendo (null = não é sessão de administrador). */
export async function clinicaDoAdminPainel(db: Db, token: string, agora = new Date()) {
  if (!token) return null;
  const [l] = await db
    .select({ s: sessoesAdminPainelCliente, a: adminsPainelCliente })
    .from(sessoesAdminPainelCliente)
    .innerJoin(adminsPainelCliente, eq(adminsPainelCliente.id, sessoesAdminPainelCliente.adminPainelId))
    .where(eq(sessoesAdminPainelCliente.tokenHash, hashToken(token)));
  if (!l || agora.getTime() - l.s.ultimoUso.getTime() > VALIDADE_MS) return null;
  return { adminPainelId: l.a.id, nome: l.a.nome, login: l.a.login, clinicaId: l.s.clinicaId };
}

/** Os clientes que o administrador pode escolher. */
export function clinicasParaAdminPainel(db: Db) {
  return db.select({ id: clinicas.id, nome: clinicas.nome, nicho: clinicas.nicho }).from(clinicas).where(isNull(clinicas.excluidaEm)).orderBy(asc(clinicas.nome));
}

/** Passa a ver este cliente. */
export async function escolherClinicaAdminPainel(db: Db, token: string, clinicaId: string) {
  const adm = await clinicaDoAdminPainel(db, token);
  if (!adm) throw new Error("Entre de novo.");
  const [c] = await db
    .select({ nome: clinicas.nome })
    .from(clinicas)
    .where(and(eq(clinicas.id, clinicaId), isNull(clinicas.excluidaEm)));
  if (!c) throw new Error("Cliente não encontrado.");
  await db.update(sessoesAdminPainelCliente).set({ clinicaId, ultimoUso: new Date() }).where(eq(sessoesAdminPainelCliente.tokenHash, hashToken(token)));
  await registrarAuditoria(db, { adminId: null, acao: "painel_cliente.admin.ver", alvo: `${adm.login} → ${c.nome}`, sucesso: true });
}
