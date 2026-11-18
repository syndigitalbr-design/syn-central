import { admins } from "@/db/schema";
import type { Db } from "@/db";
import { registrarAuditoria } from "@/lib/auditoria";
import { cifrar } from "@/lib/seguranca/cripto";
import { hashSenha } from "@/lib/seguranca/senha";
import { gerarSegredoTotp, urlOtpauth } from "@/lib/seguranca/totp";

export const SENHA_MINIMA = 12;

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Cria um admin. Devolve o segredo do código de 2 etapas para cadastrar no celular. */
export async function criarAdmin(
  db: Db,
  dados: { nome: string; email: string; senha: string },
): Promise<{ id: string; segredo: string; otpauth: string }> {
  if (dados.senha.length < SENHA_MINIMA) {
    throw new Error(`A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres`);
  }
  const email = normalizarEmail(dados.email);
  const segredo = gerarSegredoTotp();
  const [a] = await db
    .insert(admins)
    .values({
      nome: dados.nome.trim(),
      email,
      senhaHash: await hashSenha(dados.senha),
      totpSegredoCifrado: cifrar(segredo),
    })
    .returning({ id: admins.id });
  await registrarAuditoria(db, {
    adminId: a.id,
    acao: "admin.criar",
    alvo: email,
    sucesso: true,
  });
  return { id: a.id, segredo, otpauth: urlOtpauth(segredo, email) };
}
