import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicas, clinicaWhatsapp } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import type { Evolution, StatusEvolution } from "./integracoes/evolution";

type StatusBanco = "sem_instancia" | "desconectado" | "conectando" | "conectado";

const paraBanco = (s: StatusEvolution): StatusBanco => (s === "inexistente" ? "sem_instancia" : s);

async function lerWhatsapp(db: Db, clinicaId: string) {
  const [l] = await db
    .select({ slug: clinicas.slug, instancia: clinicaWhatsapp.instancia, status: clinicaWhatsapp.status })
    .from(clinicas)
    .innerJoin(clinicaWhatsapp, eq(clinicaWhatsapp.clinicaId, clinicas.id))
    .where(eq(clinicas.id, clinicaId));
  if (!l) throw new Error("Clínica não encontrada");
  return l;
}

async function gravar(db: Db, clinicaId: string, instancia: string | null, status: StatusBanco) {
  await db
    .update(clinicaWhatsapp)
    .set({ instancia, status, atualizadoEm: new Date() })
    .where(eq(clinicaWhatsapp.clinicaId, clinicaId));
}

/** Roda a ação e registra na auditoria, com sucesso ou falha. */
async function auditado<T>(
  db: Db,
  adminId: string | null,
  acao: string,
  clinicaId: string,
  depois: unknown,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    const r = await fn();
    await registrarAuditoria(db, { adminId, acao, alvo: clinicaId, depois, sucesso: true });
    return r;
  } catch (e) {
    await registrarAuditoria(db, {
      adminId, acao, alvo: clinicaId,
      depois: { erro: e instanceof Error ? e.message : String(e) }, sucesso: false,
    });
    throw e;
  }
}

/** Cria a instância syn-<slug> na Evolution (o QR Code vem depois). */
export async function conectarWhatsapp(db: Db, evo: Evolution, adminId: string | null, clinicaId: string) {
  const w = await lerWhatsapp(db, clinicaId);
  const instancia = w.instancia ?? `syn-${w.slug}`;
  await auditado(db, adminId, "whatsapp.conectar", clinicaId, { instancia }, async () => {
    if (!w.instancia) await evo.criarInstancia(instancia);
    await gravar(db, clinicaId, instancia, "conectando");
  });
  return instancia;
}

/** Liga a clínica a uma instância que já existe na Evolution (ex.: syn-teste). */
export async function vincularInstancia(
  db: Db,
  evo: Evolution,
  adminId: string | null,
  clinicaId: string,
  nome: string,
) {
  const instancia = nome.trim();
  await auditado(db, adminId, "whatsapp.vincular", clinicaId, { instancia }, async () => {
    if (!/^[\w.-]{1,60}$/.test(instancia)) throw new Error("Nome de instância inválido.");
    const s = await evo.status(instancia);
    if (s === "inexistente") throw new Error(`A instância "${instancia}" não existe na Evolution.`);
    await gravar(db, clinicaId, instancia, paraBanco(s));
  });
}

/** Pergunta à Evolution o status real e atualiza o banco (que o n8n e a lista usam). */
export async function sincronizarWhatsapp(db: Db, evo: Evolution, clinicaId: string): Promise<StatusBanco> {
  const w = await lerWhatsapp(db, clinicaId);
  if (!w.instancia) return "sem_instancia";
  const s = paraBanco(await evo.status(w.instancia));
  if (s === "sem_instancia") await gravar(db, clinicaId, null, s);
  else if (s !== w.status) await gravar(db, clinicaId, w.instancia, s);
  return s;
}

export async function desconectarWhatsapp(db: Db, evo: Evolution, adminId: string | null, clinicaId: string) {
  const w = await lerWhatsapp(db, clinicaId);
  if (!w.instancia) return;
  await auditado(db, adminId, "whatsapp.desconectar", clinicaId, { instancia: w.instancia }, async () => {
    await evo.desconectar(w.instancia!);
    await gravar(db, clinicaId, w.instancia, "desconectado");
  });
}
