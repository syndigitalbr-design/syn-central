import { inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { admins } from "@/db/schema";
import { avisarPresencaMudou } from "@/lib/ao-vivo";

/** Quanto tempo sem sinal para deixar de contar como "online". */
export const JANELA_ONLINE_MS = 45_000;

/**
 * Presença fica só na memória do servidor (não grava no banco a cada 15 s).
 * Chave = aparelho/aba (token da sessão); valor = quem é e quando deu sinal.
 * O painel roda num servidor só, então a memória dele é a fonte certa. Reiniciar zera
 * (em 15 s cada aba aberta avisa de novo).
 */
// no globalThis: uma lista só para o processo inteiro (o Next tem várias cópias deste arquivo)
const global_ = globalThis as unknown as { __synPresenca?: Map<string, { adminId: string; visto: number }> };
const sinais = (global_.__synPresenca ??= new Map());

/** A tela aberta avisa "estou aqui" (não renova o prazo do login). */
export function marcarPresenca(aparelho: string, adminId: string, agora: Date): void {
  const antes = sinais.get(aparelho);
  sinais.set(aparelho, { adminId, visto: agora.getTime() });
  // chegou agora (ou voltou depois de sumir): as outras telas atualizam "quem está online"
  if (!antes || antes.visto < agora.getTime() - JANELA_ONLINE_MS) avisarPresencaMudou();
}

/** A pessoa está com o painel aberto em algum aparelho agora? */
export function adminOnline(adminId: string, agora = Date.now()): boolean {
  for (const s of sinais.values()) if (s.adminId === adminId && s.visto >= agora - JANELA_ONLINE_MS) return true;
  return false;
}

/**
 * Ao sair, a pessoa deixa de aparecer na hora. Se não sobrou nenhum aparelho dela aberto, some
 * também a seta do mouse e a borda dela (antes ficavam até 1 min: trocar de conta no mesmo
 * navegador mostrava a conta anterior "junto").
 */
export function removerPresenca(aparelho: string): void {
  const s = sinais.get(aparelho);
  if (!sinais.delete(aparelho)) return;
  avisarPresencaMudou();
  if (s && !adminOnline(s.adminId)) {
    void import("@/lib/cursores").then(({ removerPosicao }) => removerPosicao(s.adminId));
  }
}

export type PessoaOnline = { id: string; nome: string; email: string; fotoUrl: string | null; aparelhos: number };

/** Quem está com o site aberto agora (uma linha por pessoa, com quantos aparelhos). */
export async function quemEstaOnline(db: Db, agora: Date): Promise<PessoaOnline[]> {
  const limite = agora.getTime() - JANELA_ONLINE_MS;
  const contagem = new Map<string, number>();
  for (const [aparelho, s] of sinais) {
    if (s.visto < limite) {
      if (s.visto < limite - 10 * 60_000) sinais.delete(aparelho); // limpeza
      continue;
    }
    contagem.set(s.adminId, (contagem.get(s.adminId) ?? 0) + 1);
  }
  if (contagem.size === 0) return [];
  const pessoas = await db
    .select({ id: admins.id, nome: admins.nome, email: admins.email, fotoUrl: admins.fotoUrl })
    .from(admins)
    .where(inArray(admins.id, [...contagem.keys()]));
  return pessoas
    .map((p) => ({ ...p, aparelhos: contagem.get(p.id) ?? 1 }))
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

/** Só para os testes. */
export function limparPresencas() {
  sinais.clear();
}
