import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, clinicaWhatsapp, contratos, googleContas, usuariosCliente } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { lerFormulario } from "./formulario-cliente";
import { donoCliente } from "./integracoes/google";

/**
 * O que o cliente ainda NÃO fez para a implantação ficar pronta (09/12/2026).
 * Cada pendência aponta a aba do cliente (sufixo da rota) que fica com a borda vermelha.
 * Quando não sobra nenhuma e o cliente está "Em implantação", ele vira "Ativa" sozinho.
 */
export type Pendencia = { aba: string; texto: string };

export async function pendenciasDoCliente(db: Db, clinicaId: string): Promise<Pendencia[]> {
  const [[wa], [ia], [google], [contrato], [acesso], formulario] = await Promise.all([
    db.select({ status: clinicaWhatsapp.status }).from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, clinicaId)),
    db.select({ prompt: clinicaIa.prompt, ligada: clinicaIa.ligada }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId)),
    db
      .select({ id: googleContas.id })
      .from(googleContas)
      .where(and(eq(googleContas.dono, donoCliente(clinicaId)), eq(googleContas.status, "conectado"))),
    db
      .select({ id: contratos.id })
      .from(contratos)
      .where(and(eq(contratos.clinicaId, clinicaId), eq(contratos.status, "assinado")))
      .limit(1),
    db.select({ id: usuariosCliente.id }).from(usuariosCliente).where(eq(usuariosCliente.clinicaId, clinicaId)).limit(1),
    lerFormulario(db, clinicaId),
  ]);
  const p: Pendencia[] = [];
  if (wa?.status !== "conectado") p.push({ aba: "whatsapp", texto: "WhatsApp não conectado" });
  if (!google) p.push({ aba: "agenda", texto: "Google Agenda não conectada" });
  if (formulario?.status !== "respondido") p.push({ aba: "formulario", texto: "Formulário não respondido" });
  if (!contrato) p.push({ aba: "contrato", texto: "Contrato não assinado" });
  if (!acesso) p.push({ aba: "acesso", texto: "Cliente sem acesso ao painel" });
  if (!ia?.prompt?.trim()) p.push({ aba: "ia", texto: "IA sem prompt" });
  else if (!ia.ligada) p.push({ aba: "ia", texto: "IA desligada" });
  return p;
}

/** Se o cliente está "Em implantação" e não falta mais nada, muda para "Ativa". Devolve as pendências. */
export async function concluirImplantacaoSePronta(db: Db, clinicaId: string): Promise<Pendencia[]> {
  const pendencias = await pendenciasDoCliente(db, clinicaId);
  if (pendencias.length) return pendencias;
  const mudou = await db
    .update(clinicas)
    .set({ status: "ativa" })
    .where(and(eq(clinicas.id, clinicaId), eq(clinicas.status, "implantacao")))
    .returning({ id: clinicas.id });
  if (mudou.length) {
    await registrarAuditoria(db, {
      adminId: null,
      acao: "clinica.implantacao_pronta",
      alvo: clinicaId,
      antes: { status: "implantacao" },
      depois: { status: "ativa", motivo: "tudo pronto (WhatsApp, agenda, formulário, contrato, acesso e IA)" },
      sucesso: true,
    });
    const { avisarTelaMudou } = await import("./ao-vivo");
    avisarTelaMudou();
  }
  return pendencias;
}
