import { and, eq, isNotNull, isNull, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, clinicaWhatsapp, recursosControle } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import type { Evolution } from "./integracoes/evolution";
import { normalizarNumero } from "./regras";

/**
 * Número de WhatsApp da clínica (o que vai atender). Digitado ao criar a clínica e conferido
 * na Evolution ANTES de criar: o WhatsApp precisa conhecer o número. Depois de conectar, o
 * painel avisa se o celular conectado for outro.
 */

/** "55 + DDD + últimos 8": o mesmo número com ou sem o 9º dígito dá a mesma chave. */
const chave = (n: string) => {
  const d = n.replace(/\D/g, "");
  return d.length >= 12 ? `${d.slice(0, 4)}${d.slice(-8)}` : d;
};

/** Os dois números são o mesmo (ignora o 9º dígito, que o WhatsApp às vezes tira)? */
export const mesmoNumero = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && chave(a) === chave(b);

/** "11 99999-0000" → "5511999990000" (ou erro em português). */
export function lerNumeroDaClinica(texto: string): string {
  const n = normalizarNumero(texto.trim());
  if (!n) throw new Error("Digite o WhatsApp da empresa com DDD, por exemplo 11 99999-0000.");
  return n;
}

export type Conferencia =
  | { estado: "existe"; detalhe: string }
  | { estado: "nao_existe"; detalhe: string }
  | { estado: "nao_conferido"; detalhe: string };

/** Pergunta à Evolution (por uma instância do Controle já conectada) se o número tem WhatsApp. */
export async function conferirNumero(db: Db, evo: Evolution, numero: string): Promise<Conferencia> {
  const doControle = await db
    .select({ i: recursosControle.instancia })
    .from(recursosControle)
    .where(and(isNotNull(recursosControle.instancia), isNull(recursosControle.excluidoEm)));
  const candidatas = [...new Set([...doControle.map((r) => r.i!), "syn-teste"])];
  for (const inst of candidatas) {
    try {
      if ((await evo.status(inst)) !== "conectado") continue;
      return (await evo.numeroTemWhatsapp(inst, numero))
        ? { estado: "existe", detalhe: "conferido na Evolution ✅" }
        : { estado: "nao_existe", detalhe: "a Evolution diz que esse número não tem WhatsApp" };
    } catch {
      continue;
    }
  }
  return { estado: "nao_conferido", detalhe: "não deu para conferir (o WhatsApp do Controle está desconectado)" };
}

/** Outra clínica (fora da lixeira) já usa este número? Devolve o nome dela. */
export async function clinicaComNumero(db: Db, numero: string, exceto?: string): Promise<string | null> {
  const linhas = await db
    .select({ nome: clinicas.nome, esperado: clinicaWhatsapp.numeroEsperado, conectado: clinicaWhatsapp.numero })
    .from(clinicas)
    .innerJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .where(and(isNull(clinicas.excluidaEm), exceto ? ne(clinicas.id, exceto) : undefined));
  return linhas.find((l) => mesmoNumero(l.esperado, numero) || mesmoNumero(l.conectado, numero))?.nome ?? null;
}

/**
 * Valida o número antes de criar ou trocar: formato, se já é de outra clínica e se tem WhatsApp.
 * "Não deu para conferir" (Controle desconectado) não bloqueia: segue e fica escrito na montagem.
 */
export async function validarNumero(db: Db, evo: Evolution | null, texto: string, exceto?: string): Promise<{ numero: string; conferencia: Conferencia }> {
  const numero = lerNumeroDaClinica(texto);
  const outra = await clinicaComNumero(db, numero, exceto);
  if (outra) throw new Error(`Esse número já é do cliente ${outra}.`);
  const conferencia: Conferencia = evo
    ? await conferirNumero(db, evo, numero)
    : { estado: "nao_conferido", detalhe: "não deu para conferir (Evolution não configurada)" };
  if (conferencia.estado === "nao_existe") {
    throw new Error("A Evolution conferiu: esse número não tem WhatsApp. Confira o DDD e o 9º dígito.");
  }
  return { numero, conferencia };
}

/** Troca o número da clínica (aba WhatsApp), conferindo de novo. */
export async function trocarNumero(db: Db, evo: Evolution | null, adminId: string | null, clinicaId: string, texto: string) {
  const { numero, conferencia } = await validarNumero(db, evo, texto, clinicaId);
  const [antes] = await db.select({ n: clinicaWhatsapp.numeroEsperado }).from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  await db.update(clinicaWhatsapp).set({ numeroEsperado: numero }).where(eq(clinicaWhatsapp.clinicaId, clinicaId));
  await registrarAuditoria(db, {
    adminId, acao: "whatsapp.numero", alvo: clinicaId, antes: { numero: antes?.n ?? null }, depois: { numero, conferencia: conferencia.estado }, sucesso: true,
  });
  return conferencia;
}
