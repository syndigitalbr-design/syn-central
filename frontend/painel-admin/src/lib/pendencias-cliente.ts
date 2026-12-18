import { and, eq, inArray, ne } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaIa, clinicas, clinicaWhatsapp, contratoArquivos, contratos, googleContas, preferencias, usuariosCliente } from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { lerFormulario } from "./formulario-cliente";
import { donoCliente } from "./integracoes/google";
import { lerConfigReservas } from "./reservas";

/**
 * O que o cliente ainda NÃO fez para a implantação ficar pronta (09/12/2026).
 * Cada pendência aponta a aba do cliente (sufixo da rota) que fica com a borda vermelha.
 * Quando não sobra nenhuma e o cliente está "Em implantação", ele vira "Ativa" sozinho.
 */
/**
 * 10/12/2026 (pedido do Matheus: "só fica vermelho quando é uma ação que EU preciso fazer"):
 * - `esperandoCliente`: a SYN já fez a parte dela (enviou); agora é com o cliente → cinza, não vermelho.
 * - `suaVez`: o cliente devolveu (formulário respondido e ainda não aberto; contrato preenchido e não
 *   assinado) → vermelho, é a vez da SYN.
 * - `oculta`: ainda não enviado (formulário, contrato) → não aparece, mas segura a implantação.
 * - `naoBloqueia`: não segura a implantação (só lembra a SYN de abrir as respostas).
 */
export type Pendencia = { aba: string; texto: string; esperandoCliente?: boolean; suaVez?: boolean; oculta?: boolean; naoBloqueia?: boolean };

/** Fica vermelho (borda da aba)? */
export const ficaVermelha = (p: Pendencia) => !p.esperandoCliente && !p.oculta;

export async function pendenciasDoCliente(db: Db, clinicaId: string): Promise<Pendencia[]> {
  const [[wa], [ia], [google], listaContratos, [acesso], formulario, reservas] = await Promise.all([
    db.select({ status: clinicaWhatsapp.status }).from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, clinicaId)),
    db.select({ prompt: clinicaIa.prompt, ligada: clinicaIa.ligada }).from(clinicaIa).where(eq(clinicaIa.clinicaId, clinicaId)),
    db
      .select({ id: googleContas.id })
      .from(googleContas)
      .where(and(eq(googleContas.dono, donoCliente(clinicaId)), eq(googleContas.status, "conectado"))),
    db
      .select({ id: contratos.id, status: contratos.status })
      .from(contratos)
      .where(and(eq(contratos.clinicaId, clinicaId), ne(contratos.status, "cancelado"))),
    db.select({ id: usuariosCliente.id }).from(usuariosCliente).where(eq(usuariosCliente.clinicaId, clinicaId)).limit(1),
    lerFormulario(db, clinicaId),
    lerConfigReservas(db, clinicaId),
  ]);
  const p: Pendencia[] = [];
  if (wa?.status !== "conectado") p.push({ aba: "whatsapp", texto: "WhatsApp não conectado" });
  // restaurante com Reservas no lugar da Agenda não precisa de Google Agenda (18/12/2026)
  if (!google && !reservas.semAgenda) p.push({ aba: "agenda", texto: "Google Agenda não conectada" });
  if (!formulario || formulario.status === "rascunho") p.push({ aba: "formulario", texto: "Formulário não enviado", oculta: true });
  else if (formulario.status === "enviado") p.push({ aba: "formulario", texto: "Formulário", esperandoCliente: true });
  else if (!formulario.lidoEm) p.push({ aba: "formulario", texto: "O cliente respondeu o formulário: abra para ler", suaVez: true, naoBloqueia: true });
  const st = listaContratos.map((c) => c.status);
  if (!st.includes("assinado")) {
    // preenchido = o cliente preencheu os dados, mas ainda falta ele assinar no gov.br e mandar o PDF
    if (st.includes("aguardando_cliente") || st.includes("preenchido")) p.push({ aba: "contrato", texto: "Contrato", esperandoCliente: true });
    else p.push({ aba: "contrato", texto: "Contrato não enviado", oculta: true });
  } else {
    // o cliente mandou o contrato assinado e a SYN ainda não abriu → é a vez da SYN conferir
    const assinados = listaContratos.filter((c) => c.status === "assinado").map((c) => c.id);
    const [mandouCliente, vistos] = await Promise.all([
      db
        .select({ id: contratoArquivos.contratoId })
        .from(contratoArquivos)
        .where(and(inArray(contratoArquivos.contratoId, assinados), eq(contratoArquivos.papel, "assinado"), eq(contratoArquivos.enviadoPor, "cliente"))),
      db.select({ chave: preferencias.chave }).from(preferencias).where(inArray(preferencias.chave, assinados.map(chaveContratoVisto))),
    ]);
    if (mandouCliente.some((a) => !vistos.some((v) => v.chave === chaveContratoVisto(a.id))))
      p.push({ aba: "contrato", texto: "O cliente mandou o contrato assinado: abra para conferir", suaVez: true, naoBloqueia: true });
  }
  if (!acesso) p.push({ aba: "acesso", texto: "Cliente sem acesso ao painel" });
  if (!ia?.prompt?.trim()) p.push({ aba: "ia", texto: "IA sem prompt" });
  else if (!ia.ligada) p.push({ aba: "ia", texto: "IA desligada" });
  return p;
}

/** Se o cliente está "Em implantação" e não falta mais nada, muda para "Ativa". Devolve as pendências. */
export async function concluirImplantacaoSePronta(db: Db, clinicaId: string): Promise<Pendencia[]> {
  const pendencias = await pendenciasDoCliente(db, clinicaId);
  if (pendencias.some((p) => !p.naoBloqueia)) return pendencias;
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

const chaveContratoVisto = (contratoId: string) => `contrato-visto:${contratoId}`;

/** A SYN abriu o contrato assinado que o cliente mandou: a aba Contrato deixa de ficar vermelha. */
export async function marcarContratosVistos(db: Db, adminId: string | null, contratoIds: string[]) {
  if (!contratoIds.length) return;
  const agora = new Date();
  await db
    .insert(preferencias)
    .values(contratoIds.map((id) => ({ chave: chaveContratoVisto(id), valor: { em: agora.toISOString() }, atualizadoPor: adminId })))
    .onConflictDoNothing({ target: preferencias.chave });
  const { avisarTelaMudou } = await import("./ao-vivo");
  avisarTelaMudou();
}
