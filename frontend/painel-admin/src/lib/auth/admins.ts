import { randomBytes } from "node:crypto";
import { admins } from "@/db/schema";
import type { Db } from "@/db";
import { registrarAuditoria } from "@/lib/auditoria";
import { cifrar } from "@/lib/seguranca/cripto";
import { hashSenha } from "@/lib/seguranca/senha";

export const SENHA_MINIMA = 10;

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Cria um admin (login com e-mail e senha). */
export async function criarAdmin(
  db: Db,
  dados: { nome: string; email: string; senha: string },
): Promise<{ id: string }> {
  if (dados.senha.length < SENHA_MINIMA) {
    throw new Error(`A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres`);
  }
  const email = normalizarEmail(dados.email);
  const [a] = await db
    .insert(admins)
    .values({
      nome: dados.nome.trim(),
      email,
      senhaHash: await hashSenha(dados.senha),
      // código de 2 etapas foi desligado (18/11); a coluna fica preenchida, sem uso
      totpSegredoCifrado: cifrar(randomBytes(20).toString("hex")),
    })
    .returning({ id: admins.id });
  await registrarAuditoria(db, { adminId: a.id, acao: "admin.criar", alvo: email, sucesso: true });
  return { id: a.id };
}

/** Troca a senha de um acesso pelo e-mail (uso administrativo) e encerra as sessões dele. */
export async function redefinirSenha(db: Db, email: string, senha: string): Promise<void> {
  if (senha.length < SENHA_MINIMA) throw new Error(`A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres`);
  const { eq } = await import("drizzle-orm");
  const { sessoes } = await import("@/db/schema");
  const alvo = normalizarEmail(email);
  const [a] = await db
    .update(admins)
    .set({ senhaHash: await hashSenha(senha), falhasLogin: 0, bloqueadoAte: null })
    .where(eq(admins.email, alvo))
    .returning({ id: admins.id });
  if (!a) throw new Error(`Não existe acesso com o e-mail ${alvo}`);
  await db.delete(sessoes).where(eq(sessoes.adminId, a.id));
  await registrarAuditoria(db, { adminId: a.id, acao: "senha.redefinir", alvo, sucesso: true });
}
