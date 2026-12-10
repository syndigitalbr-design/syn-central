import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { clinicaRegras, type Horarios } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";

export const DIAS = [
  ["seg", "Segunda"],
  ["ter", "Terça"],
  ["qua", "Quarta"],
  ["qui", "Quinta"],
  ["sex", "Sexta"],
  ["sab", "Sábado"],
  ["dom", "Domingo"],
] as const;
type Dia = (typeof DIAS)[number][0];

/** Telefone em qualquer formato → só dígitos com 55 na frente. null se não parece telefone do Brasil. */
export function normalizarNumero(s: string): string | null {
  const d = s.replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) return `55${d}`;
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return d;
  return null;
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Lê os campos <dia>_abre / <dia>_fecha do formulário. Vazio = fechado. */
export function horariosDoFormulario(f: FormData): Partial<Horarios> {
  const r: Partial<Horarios> = {};
  for (const [dia, nome] of DIAS) {
    const abre = String(f.get(`${dia}_abre`) ?? "").trim();
    const fecha = String(f.get(`${dia}_fecha`) ?? "").trim();
    if (!abre && !fecha) {
      r[dia as Dia] = [];
      continue;
    }
    if (!HORA.test(abre) || !HORA.test(fecha)) {
      throw new Error(`${nome}: preencha abertura e fechamento (ou deixe os dois vazios).`);
    }
    if (abre >= fecha) throw new Error(`${nome}: o fechamento precisa ser depois da abertura.`);
    r[dia as Dia] = [[abre, fecha]];
  }
  return r;
}

const esquema = z.object({
  horarios: z.record(z.string(), z.array(z.tuple([z.string(), z.string()]))),
  /** Sem este campo, a lista fica como está (09/12/2026: os números ignorados agora se editam na aba IA). */
  numerosIgnorados: z.string().optional(),
  pausaHumanaMinutos: z.coerce
    .number({ message: "Pausa precisa ser um número de minutos." })
    .int()
    .min(0, "Pausa não pode ser negativa.")
    .max(10_080, "Pausa máxima: 7 dias (10080 minutos)."),
});

export async function salvarRegras(
  db: Db,
  adminId: string | null,
  clinicaId: string,
  dados: z.input<typeof esquema>,
) {
  const d = esquema.parse(dados);
  const [antes] = await db.select().from(clinicaRegras).where(eq(clinicaRegras.clinicaId, clinicaId));
  const numeros: string[] = d.numerosIgnorados === undefined ? [...(antes?.numerosIgnorados ?? [])] : [];
  for (const linha of (d.numerosIgnorados ?? "").split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean)) {
    const n = normalizarNumero(linha);
    if (!n) throw new Error(`Número ignorado inválido: "${linha}". Use DDD + número.`);
    if (!numeros.includes(n)) numeros.push(n);
  }
  const novo = {
    horarios: d.horarios as Partial<Horarios>,
    numerosIgnorados: numeros,
    pausaHumanaMinutos: d.pausaHumanaMinutos,
  };
  await db.update(clinicaRegras).set(novo).where(eq(clinicaRegras.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId, acao: "regras.salvar", alvo: clinicaId,
    antes: antes && { horarios: antes.horarios, numerosIgnorados: antes.numerosIgnorados, pausaHumanaMinutos: antes.pausaHumanaMinutos },
    depois: novo, sucesso: true,
  });
}
