import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, sessoes } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { hashSenha } from "@/lib/seguranca/senha";
import { criarAdmin, normalizarEmail, SENHA_MINIMA } from "./admins";

/**
 * O DONO da SYN Central. Definido aqui no código (não no banco): ninguém consegue
 * remover, rebaixar ou trocar a senha dele pelo site. Se algo der errado, a senha dele
 * só muda pelo terminal do servidor (npm run admin:senha / node redefinir-senha).
 */
export const EMAIL_DONO = "syndigital.br@gmail.com";

export const ehDono = (email: string) => normalizarEmail(email) === EMAIL_DONO;

async function exigirDono(db: Db, porId: string) {
  const [quem] = await db.select({ email: admins.email }).from(admins).where(eq(admins.id, porId));
  if (!quem || !ehDono(quem.email)) throw new Error("Só o dono (syndigital.br@gmail.com) pode mexer nos acessos.");
}

async function lerAlvo(db: Db, id: string) {
  const [alvo] = await db.select().from(admins).where(eq(admins.id, id));
  if (!alvo) throw new Error("Acesso não encontrado.");
  if (ehDono(alvo.email)) throw new Error("O acesso do dono não pode ser alterado pelo site.");
  return alvo;
}

/** Lista de quem tem acesso (o dono primeiro). */
export async function listarAcessos(db: Db) {
  const lista = await db
    .select({ id: admins.id, nome: admins.nome, email: admins.email, fotoUrl: admins.fotoUrl, papel: admins.papel, areasBloqueadas: admins.areasBloqueadas, contratosLiberado: admins.contratosLiberado, criadoEm: admins.criadoEm })
    .from(admins)
    .orderBy(asc(admins.nome));
  return lista
    .map((a) => ({ ...a, dono: ehDono(a.email) }))
    .sort((a, b) => Number(b.dono) - Number(a.dono));
}

/**
 * Cria um acesso novo. Só o dono. O e-mail precisa ser digitado duas vezes, por
 * extenso e igual (é a "aprovação escrita").
 */
export async function criarAcesso(
  db: Db,
  porId: string,
  dados: { nome: string; email: string; emailConfirmacao: string; senha: string; senhaConfirmacao: string; papel?: string },
): Promise<string> {
  await exigirDono(db, porId);
  const email = normalizarEmail(dados.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error("Digite o e-mail completo, por exemplo nome@gmail.com.");
  if (email !== normalizarEmail(dados.emailConfirmacao)) {
    throw new Error("A confirmação do e-mail não bate. Digite o e-mail por extenso nas duas vezes.");
  }
  if (dados.senha !== dados.senhaConfirmacao) throw new Error("As senhas não conferem.");
  if (dados.nome.trim().length < 2) throw new Error("Digite o nome da pessoa.");
  const [existe] = await db.select({ id: admins.id }).from(admins).where(eq(admins.email, email));
  if (existe) throw new Error("Esse e-mail já tem acesso.");
  const papel = dados.papel === "leitura" ? "leitura" : "total";
  const { id } = await criarAdmin(db, { nome: dados.nome, email, senha: dados.senha });
  if (papel === "leitura") await db.update(admins).set({ papel }).where(eq(admins.id, id));
  await registrarAuditoria(db, { adminId: porId, acao: "acesso.criar", alvo: email, depois: { papel }, sucesso: true });
  return id;
}

export const NOMES_PAPEL = { total: "Acesso total", leitura: "Só leitura" } as const;

/** O dono troca o tipo de acesso de alguém (total ↔ só leitura). Vale na próxima tela que a pessoa abrir. */
export async function mudarPapel(db: Db, porId: string, alvoId: string, papel: string) {
  await exigirDono(db, porId);
  const alvo = await lerAlvo(db, alvoId);
  if (papel !== "total" && papel !== "leitura") throw new Error("Tipo de acesso inválido.");
  await db.update(admins).set({ papel }).where(eq(admins.id, alvoId));
  await registrarAuditoria(db, { adminId: porId, acao: "acesso.papel", alvo: alvo.email, antes: { papel: alvo.papel }, depois: { papel }, sucesso: true });
}

/** O dono escolhe quais áreas a pessoa NÃO vê. Vale na próxima tela que ela abrir. */
export async function definirAreas(db: Db, porId: string, alvoId: string, bloqueadas: string[]) {
  await exigirDono(db, porId);
  const alvo = await lerAlvo(db, alvoId);
  const { limparAreas } = await import("./areas");
  const lista = limparAreas(bloqueadas);
  await db.update(admins).set({ areasBloqueadas: lista }).where(eq(admins.id, alvoId));
  await registrarAuditoria(db, { adminId: porId, acao: "acesso.areas", alvo: alvo.email, antes: { bloqueadas: alvo.areasBloqueadas }, depois: { bloqueadas: lista }, sucesso: true });
}

/** O dono define uma senha nova para outra pessoa (e derruba as sessões dela). */
export async function redefinirSenhaDeOutro(db: Db, porId: string, alvoId: string, senha: string, confirmacao: string) {
  await exigirDono(db, porId);
  const alvo = await lerAlvo(db, alvoId);
  if (senha !== confirmacao) throw new Error("As senhas não conferem.");
  if (senha.length < SENHA_MINIMA) throw new Error(`A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`);
  await db
    .update(admins)
    .set({ senhaHash: await hashSenha(senha), falhasLogin: 0, bloqueadoAte: null })
    .where(eq(admins.id, alvoId));
  await db.delete(sessoes).where(eq(sessoes.adminId, alvoId));
  await registrarAuditoria(db, { adminId: porId, acao: "acesso.senha", alvo: alvo.email, sucesso: true });
}

/** Remove o acesso (precisa digitar o e-mail da pessoa para confirmar). Não vale para o dono. */
export async function removerAcesso(db: Db, porId: string, alvoId: string, confirmacao: string) {
  await exigirDono(db, porId);
  const alvo = await lerAlvo(db, alvoId);
  if (normalizarEmail(confirmacao) !== alvo.email) {
    throw new Error(`Para remover, digite o e-mail por extenso: ${alvo.email}`);
  }
  await db.delete(admins).where(eq(admins.id, alvoId));
  await registrarAuditoria(db, { adminId: porId, acao: "acesso.remover", alvo: alvo.email, sucesso: true });
}
