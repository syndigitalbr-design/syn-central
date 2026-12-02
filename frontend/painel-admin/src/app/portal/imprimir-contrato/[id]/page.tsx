import { notFound } from "next/navigation";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { abrirContrato, contratoEmHtml } from "@/lib/contratos/contratos";
import { BotaoImprimir } from "@/components/botao-imprimir";

/** Contrato para salvar em PDF (painel do cliente). Só o da empresa da sessão, já liberado. */
export default async function ImprimirContratoCliente({ params }: PageProps<"/portal/imprimir-contrato/[id]">) {
  const c = await exigirCliente();
  const { id } = await params;
  const contrato = await abrirContrato(await db(), id).catch(() => null);
  if (!contrato || contrato.clinicaId !== c.clinicaId || contrato.status === "rascunho" || contrato.status === "cancelado") notFound();
  return (
    <main className="pagina-contrato">
      <BotaoImprimir />
      <div className="texto-contrato" dangerouslySetInnerHTML={{ __html: contratoEmHtml(contrato.texto) }} />
    </main>
  );
}
