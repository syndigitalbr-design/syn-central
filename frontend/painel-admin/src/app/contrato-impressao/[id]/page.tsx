import { redirect } from "next/navigation";
import { db } from "@/db";
import { adminAtual } from "@/lib/auth/sessao";
import { abrirContrato, contratoEmHtml, podeContratos } from "@/lib/contratos/contratos";
import { BotaoImprimir } from "@/components/botao-imprimir";

/** Contrato para imprimir ou salvar em PDF (admin). Página limpa, sem o menu do painel. */
export default async function ImpressaoContrato({ params }: PageProps<"/contrato-impressao/[id]">) {
  const admin = await adminAtual();
  if (!admin) redirect("/entrar");
  const banco = await db();
  if (!(await podeContratos(banco, admin.id))) redirect("/contratos");
  const { id } = await params;
  const c = await abrirContrato(banco, id);
  return (
    <main className="pagina-contrato">
      <BotaoImprimir />
      <div className="texto-contrato" dangerouslySetInnerHTML={{ __html: contratoEmHtml(c.texto) }} />
    </main>
  );
}
