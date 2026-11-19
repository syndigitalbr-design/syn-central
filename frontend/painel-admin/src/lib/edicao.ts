import { and, desc, eq, gt, inArray, isNull, ne, or } from "drizzle-orm";
import type { Db } from "@/db";
import { admins, auditoria } from "@/db/schema";

/**
 * Aviso de edição simultânea (item K da lista A–L). Cada formulário manda a hora em que foi
 * aberto (campo escondido `_aberto_em`, ver <Formulario versao>). Ao salvar, se OUTRA pessoa
 * salvou o mesmo item depois disso (pela Auditoria), recusa com "Fulano mudou isso às 14:02"
 * em vez de sobrescrever. Sem migration: a Auditoria já guarda quem, o quê e quando.
 */
export const CAMPO_ABERTO_EM = "_aberto_em";

export class EdicaoSimultanea extends Error {
  constructor(quem: string, quando: Date) {
    const hora = quando.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
    super(`${quem} mudou isso às ${hora}, depois que você abriu esta tela. Recarregue a página para ver o que mudou e salve de novo.`);
    this.name = "EdicaoSimultanea";
  }
}

/**
 * Confere se alguém salvou `acoes` neste `alvo` depois que o formulário foi aberto.
 * Sem o campo (formulário antigo), não confere.
 */
export async function conferirEdicao(db: Db, adminId: string, alvo: string, acoes: string[], form: FormData): Promise<void> {
  const abertoEm = Number(form.get(CAMPO_ABERTO_EM));
  if (!Number.isFinite(abertoEm) || abertoEm <= 0) return;
  const [ultima] = await db
    .select({ quem: admins.nome, quando: auditoria.criadoEm })
    .from(auditoria)
    .leftJoin(admins, eq(admins.id, auditoria.adminId))
    .where(
      and(
        eq(auditoria.alvo, alvo),
        inArray(auditoria.acao, acoes),
        eq(auditoria.sucesso, true),
        gt(auditoria.criadoEm, new Date(abertoEm)),
        or(isNull(auditoria.adminId), ne(auditoria.adminId, adminId)),
      ),
    )
    .orderBy(desc(auditoria.criadoEm))
    .limit(1);
  if (ultima) throw new EdicaoSimultanea(ultima.quem ?? "Alguém", ultima.quando);
}

/** Hora em que a tela foi montada no servidor (vai no <Formulario versao>). */
export const abertoAgora = () => Date.now();
