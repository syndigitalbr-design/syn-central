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
