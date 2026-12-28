import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clinicaWhatsapp, contratos } from "@/db/schema";
import { catalogosLigados, listarCatalogos } from "../catalogos";
import { lerFormulario } from "../formulario-cliente";

/**
 * AVISOS DO PAINEL DO CLIENTE (10/12/2026, pedido do Matheus): o que o cliente tem para fazer.
 * Cada aviso fica no sino (com a bolinha vermelha) até ele fazer; quando chega um novo, abre um
 * popup uma vez. O `id` muda quando chega algo novo (ex.: a SYN reenviou o formulário), para o
 * popup aparecer de novo.
 */
export type AvisoCliente = { id: string; emoji: string; titulo: string; texto: string; href: string; botao: string };

export async function avisosDoCliente(db: Db, clinicaId: string): Promise<AvisoCliente[]> {
  const [geral, agenda, [contrato], [wa]] = await Promise.all([
    lerFormulario(db, clinicaId),
    lerFormulario(db, clinicaId, "agenda"),
    db
      .select({ id: contratos.id, numero: contratos.numero, liberadoEm: contratos.liberadoEm })
      .from(contratos)
      .where(and(eq(contratos.clinicaId, clinicaId), eq(contratos.status, "aguardando_cliente")))
      .orderBy(desc(contratos.criadoEm))
      .limit(1),
    db.select({ status: clinicaWhatsapp.status }).from(clinicaWhatsapp).where(eq(clinicaWhatsapp.clinicaId, clinicaId)),
  ]);
  const a: AvisoCliente[] = [];
  if (geral?.status === "enviado")
    a.push({
      id: `formulario:${geral.enviadoEm ?? ""}`,
      emoji: "📝",
      titulo: "Formulário para responder",
      texto: "A SYN mandou perguntas para a IA aprender a atender do seu jeito.",
      href: "/formulario?qual=geral",
      botao: "Responder agora",
    });
  if (agenda?.status === "enviado")
    a.push({
      id: `agenda:${agenda.enviadoEm ?? ""}`,
      emoji: "📅",
      titulo: "Ficha da agenda para responder",
      texto: "Horários, serviços e quem atende: para a IA marcar horários certinho.",
      href: "/formulario?qual=agenda",
      botao: "Responder agora",
    });
  if (await catalogosLigados(db, clinicaId))
    for (const c of await listarCatalogos(db, clinicaId))
      if (c.situacao === "vencido")
        a.push({
          id: `catalogo:${c.id}:${c.valeAte}`,
          emoji: "📚",
          titulo: `O catálogo “${c.nome}” venceu`,
          texto: "A IA parou de mandar esse catálogo. Coloque o novo no lugar.",
          href: "/catalogos",
          botao: "Colocar o novo",
        });
  if (contrato)
    a.push({
      id: `contrato:${contrato.id}`,
      emoji: "✍️",
      titulo: `Contrato ${contrato.numero} para preencher`,
      texto: "Preencha os seus dados no contrato.",
      href: "/contrato",
      botao: "Abrir o contrato",
    });
  if (wa?.status === "desconectado")
    a.push({
      id: "whatsapp:desconectado",
      emoji: "📵",
      titulo: "WhatsApp desconectado",
      texto: "A IA não consegue responder enquanto o WhatsApp estiver desconectado.",
      href: "/whatsapp",
      botao: "Conectar de novo",
    });
  return a;
}
