import { createHash, randomBytes } from "node:crypto";
import { and, asc, eq, lt, ne, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { adminsPainelCliente, clinicas, sessoesAdminPainelCliente, sessoesCliente, usuariosCliente } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { hashSenha, verificarSenha } from "@/lib/seguranca/senha";

/**
 * LOGIN DO PAINEL DO CLIENTE (clientes.syngroup.online, 25/11/2026). Totalmente separado do login da
 * SYN: tabela `usuarios_cliente`, sessões em `sessoes_cliente`, cookie `syn_cliente`. Quem cria e
 * remove os logins é a SYN, no admin (aba "Acesso do cliente" de cada cliente). Cada login enxerga
 * SÓ a clínica dele: toda tela do cliente usa o `clinicaId` da sessão, nunca um que venha da tela.
 */
export const COOKIE_CLIENTE = "syn_cliente";
export const SENHA_MINIMA_CLIENTE = 8;
const MAX_FALHAS = 5;
const BLOQUEIO_MS = 15 * 60_000;
/** Sem usar por 30 dias, precisa entrar de novo. */
export const VALIDADE_MS = 30 * 86_400_000;

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const normalizar = (e: string) => e.trim().toLowerCase();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let hashFalso: Promise<string> | undefined;

/** "Dra. Ana Souza" → "Ana" (pula Dr., Dra., Sr., Sra., Prof.). */
export function primeiroNomeCliente(nome: string) {
  const partes = nome.trim().split(/\s+/);
  const p = partes.find((x) => !/^(dr|dra|sr|sra|srta|prof|profa)\.?$/i.test(x));
  return p ?? partes[0] ?? "";
}

/** `admin: true` = um administrador do painel do cliente vendo este cliente (não tem perfil nem senha para trocar aqui). */
export type ClienteLogado = { usuarioId: string; nome: string; email: string; fotoUrl: string | null; clinicaId: string; clinicaNome: string; admin?: boolean };

// ── no admin: a SYN cria e cuida dos logins ──
/**
 * Confere o login ANTES de cadastrar o cliente (05/12/2026: o login nasce junto com o cliente): e-mail
 * válido e livre, senha com o mínimo. Assim o cadastro não fica pela metade.
 */
export async function conferirNovoLogin(db: Db, d: { email: string; senha: string }) {
  const email = normalizar(d.email);
  if (!EMAIL.test(email)) throw new Error("E-mail do login inválido.");
  if (d.senha.length < SENHA_MINIMA_CLIENTE) throw new Error(`A senha do login precisa de pelo menos ${SENHA_MINIMA_CLIENTE} caracteres.`);
  const [ja] = await db.select({ id: usuariosCliente.id }).from(usuariosCliente).where(eq(usuariosCliente.email, email));
  if (ja) throw new Error("Esse e-mail já tem acesso ao painel do cliente.");
  const [jaAdmin] = await db.select({ id: adminsPainelCliente.id }).from(adminsPainelCliente).where(eq(adminsPainelCliente.login, email));
  if (jaAdmin) throw new Error("Esse e-mail já é o login de um administrador do painel do cliente.");
}

export async function criarAcessoCliente(db: Db, adminId: string | null, clinicaId: string, d: { nome: string; email: string; senha: string }) {
  const nome = d.nome.trim();
  const email = normalizar(d.email);
  if (!nome) throw new Error("Escreva o nome da pessoa.");
  if (!EMAIL.test(email)) throw new Error("E-mail inválido.");
  if (d.senha.length < SENHA_MINIMA_CLIENTE) throw new Error(`A senha precisa de pelo menos ${SENHA_MINIMA_CLIENTE} caracteres.`);
  // um login por cliente (03/12/2026): para trocar a pessoa, troque a senha ou apague o login atual
  const [jaTem] = await db.select({ id: usuariosCliente.id }).from(usuariosCliente).where(eq(usuariosCliente.clinicaId, clinicaId)).limit(1);
  if (jaTem) throw new Error("Este cliente já tem um login. Para trocar a pessoa, apague o login atual ou troque a senha dele.");
  const [ja] = await db.select({ id: usuariosCliente.id }).from(usuariosCliente).where(eq(usuariosCliente.email, email));
  if (ja) throw new Error("Esse e-mail já tem acesso ao painel do cliente.");
  const [jaAdmin] = await db.select({ id: adminsPainelCliente.id }).from(adminsPainelCliente).where(eq(adminsPainelCliente.login, email));
  if (jaAdmin) throw new Error("Esse e-mail já é o login de um administrador do painel do cliente.");
  const [c] = await db.select({ nome: clinicas.nome }).from(clinicas).where(eq(clinicas.id, clinicaId));
  if (!c) throw new Error("Cliente não encontrado.");
  const [u] = await db
    .insert(usuariosCliente)
    .values({ clinicaId, nome, email, senhaHash: await hashSenha(d.senha), criadoPor: adminId })
    .returning({ id: usuariosCliente.id });
  await registrarAuditoria(db, { adminId, acao: "cliente.acesso.criar", alvo: `${email} (${c.nome})`, sucesso: true });
  return u.id;
}

export function listarAcessosCliente(db: Db, clinicaId: string) {
  return db
    .select({ id: usuariosCliente.id, nome: usuariosCliente.nome, email: usuariosCliente.email, ultimoLoginEm: usuariosCliente.ultimoLoginEm, criadoEm: usuariosCliente.criadoEm })
    .from(usuariosCliente)
    .where(eq(usuariosCliente.clinicaId, clinicaId))
    .orderBy(asc(usuariosCliente.nome));
}

/** Confere que o login é DESTE cliente (o admin não mexe em login de outro cliente por engano). */
async function doCliente(db: Db, clinicaId: string, usuarioId: string) {
  const [u] = await db.select().from(usuariosCliente).where(and(eq(usuariosCliente.id, usuarioId), eq(usuariosCliente.clinicaId, clinicaId)));
  if (!u) throw new Error("Esse acesso não existe mais.");
  return u;
}

export async function removerAcessoCliente(db: Db, adminId: string | null, clinicaId: string, usuarioId: string) {
  const u = await doCliente(db, clinicaId, usuarioId);
  await db.delete(usuariosCliente).where(eq(usuariosCliente.id, u.id));
  await registrarAuditoria(db, { adminId, acao: "cliente.acesso.remover", alvo: u.email, sucesso: true });
}

/** Nova senha (a pessoa sai de todos os aparelhos). */
export async function redefinirSenhaCliente(db: Db, adminId: string | null, clinicaId: string, usuarioId: string, senha: string) {
  if (senha.length < SENHA_MINIMA_CLIENTE) throw new Error(`A senha precisa de pelo menos ${SENHA_MINIMA_CLIENTE} caracteres.`);
  const u = await doCliente(db, clinicaId, usuarioId);
  await db.update(usuariosCliente).set({ senhaHash: await hashSenha(senha), falhasLogin: 0, bloqueadoAte: null }).where(eq(usuariosCliente.id, u.id));
  await db.delete(sessoesCliente).where(eq(sessoesCliente.usuarioId, u.id));
  await registrarAuditoria(db, { adminId, acao: "cliente.acesso.senha", alvo: u.email, sucesso: true });
}

// ── no painel do cliente ──
type Conta = { id: string; senhaHash: string; falhasLogin: number; bloqueadoAte: Date | null };

/**
 * Login com e-mail (cliente) ou com o login livre de um administrador do painel do cliente.
 * 5 erros seguidos bloqueiam por 15 minutos.
 */
export async function entrarCliente(db: Db, login: string, senha: string, agora = new Date()): Promise<{ ok: true; token: string } | { ok: false; motivo: "invalido" | "bloqueado" }> {
  const chave = normalizar(login);
  const [u] = chave ? await db.select().from(usuariosCliente).where(eq(usuariosCliente.email, chave)) : [];
  const [adm] = !u && chave ? await db.select().from(adminsPainelCliente).where(eq(adminsPainelCliente.login, chave)) : [];
  const conta: Conta | undefined = u ?? adm;
  if (!conta) {
    // gasta o mesmo tempo de uma senha errada (não dá para descobrir quais logins existem)
    hashFalso ??= hashSenha("senha-que-nao-existe");
    await verificarSenha(senha, await hashFalso);
    return { ok: false, motivo: "invalido" };
  }
  const tabela = u ? usuariosCliente : adminsPainelCliente;
  if (conta.bloqueadoAte && conta.bloqueadoAte > agora) return { ok: false, motivo: "bloqueado" };
  if (!(await verificarSenha(senha, conta.senhaHash))) {
    // soma o erro NO BANCO (auditoria 27/11/2026): tentativas ao mesmo tempo não passam do limite
    const [r] = await db
      .update(tabela)
      .set({ falhasLogin: sql`${tabela.falhasLogin} + 1` })
      .where(eq(tabela.id, conta.id))
      .returning({ falhas: tabela.falhasLogin });
    const bloquear = (r?.falhas ?? 0) >= MAX_FALHAS;
    if (bloquear) await db.update(tabela).set({ falhasLogin: 0, bloqueadoAte: new Date(agora.getTime() + BLOQUEIO_MS) }).where(eq(tabela.id, conta.id));
    return { ok: false, motivo: bloquear ? "bloqueado" : "invalido" };
  }
  const token = randomBytes(32).toString("base64url");
  await db.update(tabela).set({ falhasLogin: 0, bloqueadoAte: null, ultimoLoginEm: agora }).where(eq(tabela.id, conta.id));
  if (u) {
    await db.insert(sessoesCliente).values({ usuarioId: u.id, tokenHash: hashToken(token), criadaEm: agora, ultimoUso: agora });
  } else {
    await db.insert(sessoesAdminPainelCliente).values({ adminPainelId: conta.id, tokenHash: hashToken(token), criadaEm: agora, ultimoUso: agora });
    await registrarAuditoria(db, { adminId: null, acao: "painel_cliente.admin.entrar", alvo: adm!.login, sucesso: true });
  }
  // limpa sessões vencidas de vez em quando
  const vencidas = new Date(agora.getTime() - VALIDADE_MS);
  await db.delete(sessoesCliente).where(lt(sessoesCliente.ultimoUso, vencidas));
  await db.delete(sessoesAdminPainelCliente).where(lt(sessoesAdminPainelCliente.ultimoUso, vencidas));
  return { ok: true, token };
}

/** Quem está logado com este token (ou null). Cada uso renova o prazo. */
export async function sessaoCliente(db: Db, token: string, agora = new Date()): Promise<ClienteLogado | null> {
  if (!token) return null;
  const [l] = await db
    .select({ s: sessoesCliente, u: usuariosCliente, c: { nome: clinicas.nome, excluidaEm: clinicas.excluidaEm } })
    .from(sessoesCliente)
    .innerJoin(usuariosCliente, eq(usuariosCliente.id, sessoesCliente.usuarioId))
    .innerJoin(clinicas, eq(clinicas.id, usuariosCliente.clinicaId))
    .where(eq(sessoesCliente.tokenHash, hashToken(token)));
  if (!l) return sessaoAdminComCliente(db, token, agora);
  if (agora.getTime() - l.s.ultimoUso.getTime() > VALIDADE_MS || l.c.excluidaEm) {
    await db.delete(sessoesCliente).where(eq(sessoesCliente.id, l.s.id));
    return null;
  }
  if (agora.getTime() - l.s.ultimoUso.getTime() > 60_000) await db.update(sessoesCliente).set({ ultimoUso: agora }).where(eq(sessoesCliente.id, l.s.id));
  return { usuarioId: l.u.id, nome: l.u.nome, email: l.u.email, fotoUrl: l.u.fotoUrl, clinicaId: l.u.clinicaId, clinicaNome: l.c.nome };
}

/** Administrador do painel do cliente que já escolheu qual cliente ver: vira um "cliente logado" daquele cliente. */
async function sessaoAdminComCliente(db: Db, token: string, agora: Date): Promise<ClienteLogado | null> {
  const [l] = await db
    .select({ s: sessoesAdminPainelCliente, a: adminsPainelCliente, c: { nome: clinicas.nome, excluidaEm: clinicas.excluidaEm } })
    .from(sessoesAdminPainelCliente)
    .innerJoin(adminsPainelCliente, eq(adminsPainelCliente.id, sessoesAdminPainelCliente.adminPainelId))
    .innerJoin(clinicas, eq(clinicas.id, sessoesAdminPainelCliente.clinicaId))
    .where(eq(sessoesAdminPainelCliente.tokenHash, hashToken(token)));
  if (!l || l.c.excluidaEm || agora.getTime() - l.s.ultimoUso.getTime() > VALIDADE_MS) return null;
  if (agora.getTime() - l.s.ultimoUso.getTime() > 60_000) await db.update(sessoesAdminPainelCliente).set({ ultimoUso: agora }).where(eq(sessoesAdminPainelCliente.id, l.s.id));
  return { usuarioId: l.a.id, nome: l.a.nome, email: l.a.login, fotoUrl: null, clinicaId: l.s.clinicaId!, clinicaNome: l.c.nome, admin: true };
}

export async function sairCliente(db: Db, token: string) {
  await db.delete(sessoesCliente).where(eq(sessoesCliente.tokenHash, hashToken(token)));
  await db.delete(sessoesAdminPainelCliente).where(eq(sessoesAdminPainelCliente.tokenHash, hashToken(token)));
}

// ── Configurações do próprio cliente ──
/** Nome e foto (o e-mail de login só muda pelo admin). */
export async function atualizarPerfilCliente(db: Db, usuarioId: string, d: { nome: string; fotoUrl: string | null }) {
  const nome = d.nome.trim();
  if (nome.length < 2 || nome.length > 60) throw new Error("O nome precisa ter entre 2 e 60 letras.");
  if (d.fotoUrl !== null && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(d.fotoUrl) || d.fotoUrl.length > 200_000)) {
    throw new Error("Foto inválida ou grande demais.");
  }
  await db.update(usuariosCliente).set({ nome, fotoUrl: d.fotoUrl }).where(eq(usuariosCliente.id, usuarioId));
}

/** Troca a própria senha (pede a atual) e sai dos outros aparelhos. */
export async function trocarSenhaCliente(db: Db, usuarioId: string, tokenAtual: string, atual: string, nova: string) {
  const [u] = await db.select().from(usuariosCliente).where(eq(usuariosCliente.id, usuarioId));
  if (!u) throw new Error("Conta não encontrada.");
  if (!(await verificarSenha(atual, u.senhaHash))) throw new Error("A senha atual está errada.");
  if (nova.length < SENHA_MINIMA_CLIENTE) throw new Error(`A nova senha precisa de pelo menos ${SENHA_MINIMA_CLIENTE} caracteres.`);
  if (nova === atual) throw new Error("A nova senha é igual à atual.");
  await db.update(usuariosCliente).set({ senhaHash: await hashSenha(nova) }).where(eq(usuariosCliente.id, usuarioId));
  await db.delete(sessoesCliente).where(and(eq(sessoesCliente.usuarioId, usuarioId), ne(sessoesCliente.tokenHash, hashToken(tokenAtual))));
}

