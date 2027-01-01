import { EditorDatasEspeciais } from "@/components/datas-especiais/editor";
import { db } from "@/db";
import { exigirCliente } from "@/lib/cliente/sessao";
import { hojeDoCliente, lerDatasEspeciais } from "@/lib/datas-especiais";
import { CabecalhoTela } from "../ui";
import { acaoDatasEspeciaisCliente } from "./acoes";

/**
 * DATAS ESPECIAIS (painel do cliente, 24/12/2026, pedido do Breno para a Rock's Pizza Bar): o dono
 * cadastra os dias que fogem do padrão (abrir numa segunda, happy hour a mais) sem mexer no padrão.
 * A mesma lista aparece no admin (cliente → aba Datas especiais).
 */
export default async function DatasEspeciais() {
  const c = await exigirCliente();
  const banco = await db();
  const [lista, hoje] = await Promise.all([lerDatasEspeciais(banco, c.clinicaId), hojeDoCliente(banco, c.clinicaId)]);
  return (
    <div className="mx-auto w-full max-w-4xl">
      <CabecalhoTela titulo="Datas especiais" subtitulo="Vai fechar, abrir num dia diferente ou ter happy hour a mais? Cadastre aqui e a IA avisa os seus clientes." />
      <EditorDatasEspeciais inicial={lista} salvar={acaoDatasEspeciaisCliente} hoje={hoje} quem="cliente" />
    </div>
  );
}
