import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { clinicaTelegram } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { validarChatId } from "./integracoes/telegram";

const esquema = z.object({
  chatId: z
    .string()
    .trim()
    .refine((v) => v === "" || validarChatId(v), "Chat ID inválido: use só números (grupos começam com -100).")
    .transform((v) => v || null),
  link: z
    .string()
    .trim()
    .refine((v) => v === "" || /^https:\/\/t\.me\//.test(v), "O link do grupo precisa começar com https://t.me/")
    .transform((v) => v || null),
});

export async function salvarTelegram(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  dados: z.input<typeof esquema>,
) {
  const d = esquema.parse(dados);
  const [antes] = await db.select().from(clinicaTelegram).where(eq(clinicaTelegram.clinicaId, clinicaId));
  await db.update(clinicaTelegram).set(d).where(eq(clinicaTelegram.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId,
    acao: "telegram.salvar",
    alvo: clinicaId,
    antes: { chatId: antes?.chatId ?? null, link: antes?.link ?? null },
    depois: d,
    sucesso: true,
  });
}
