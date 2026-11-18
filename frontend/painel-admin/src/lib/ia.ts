import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { clinicaIa } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";

/** Sugestões (a IA é trocável: o n8n usa o que estiver aqui). */
export const MODELOS_SUGERIDOS = ["claude-haiku-5-5", "claude-sonnet-5-5"];

const esquema = z.object({
  prompt: z.string().max(20_000, "Prompt muito longo (máx. 20 mil caracteres)."),
  modelo: z.string().trim().max(80),
  limiteReais: z
    .string()
    .trim()
    .transform((v) => Number(v.replace(/\./g, "").replace(",", ".") || "0"))
    .pipe(
      z
        .number({ message: "Limite precisa ser um valor em reais, como 150,00." })
        .min(0, "Limite não pode ser negativo.")
        .max(100_000),
    ),
});

async function lerIa(db: Db, clinicaId: string) {
  const [l] = await db.select().from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId));
  if (!l) throw new Error("Clínica não encontrada");
  return l;
}

export async function salvarIa(db: Db, adminId: string | null, clinicaId: string, dados: z.input<typeof esquema>) {
  const d = esquema.parse(dados);
  const antes = await lerIa(db, clinicaId);
  const novo = { prompt: d.prompt, modelo: d.modelo, limiteMensalCentavos: Math.round(d.limiteReais * 100) };
  await db.update(clinicaIa).set(novo).where(eq(clinicaIa.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId, acao: "ia.salvar", alvo: clinicaId,
    antes: { prompt: antes.prompt, modelo: antes.modelo, limiteMensalCentavos: antes.limiteMensalCentavos },
    depois: novo, sucesso: true,
  });
}

/** Liga ou desliga a IA da clínica (o n8n confere isso a cada mensagem). */
export async function alternarIa(db: Db, adminId: string | null, clinicaId: string, ligada: boolean) {
  const atual = await lerIa(db, clinicaId);
  if (ligada && (!atual.prompt.trim() || !atual.modelo.trim())) {
    throw new Error("Antes de ligar, salve o prompt e o modelo da IA.");
  }
  await db.update(clinicaIa).set({ ligada }).where(eq(clinicaIa.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId, acao: ligada ? "ia.ligar" : "ia.desligar", alvo: clinicaId,
    antes: { ligada: atual.ligada }, depois: { ligada }, sucesso: true,
  });
}
