import { EditorDatasEspeciais } from "@/components/datas-especiais/editor";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { hojeDoCliente, lerDatasEspeciais } from "@/lib/datas-especiais";
import { acaoDatasEspeciaisAdmin } from "./acoes";

/**
 * Aba Datas especiais (24/12/2026): a mesma lista que o cliente edita em clientes.syngroup.online →
 * Datas especiais. O que um salva aparece no outro sozinho (avisarTelaMudou).
 */
export default async function AbaDatas({ params }: PageProps<"/clinicas/[id]/datas">) {
  const { id } = await params;
  await clinicaDaRota(id);
  const banco = await db();
  const [lista, hoje] = await Promise.all([lerDatasEspeciais(banco, id), hojeDoCliente(banco, id)]);
  return (
    <Painel titulo="Datas especiais" descricao="Dias em que o cliente fecha, abre fora do padrão e promoções a mais (ex.: happy hour extra). O cliente edita isto no painel dele; o prompt não muda.">
      <EditorDatasEspeciais inicial={lista} salvar={acaoDatasEspeciaisAdmin.bind(null, id)} hoje={hoje} quem="admin" />
    </Painel>
  );
}
