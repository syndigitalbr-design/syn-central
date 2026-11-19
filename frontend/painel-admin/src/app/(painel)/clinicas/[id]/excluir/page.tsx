import { Formulario } from "@/components/formulario";
import { Campo, Painel } from "@/components/ui";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { DIAS_NA_LIXEIRA } from "@/lib/orquestracao";
import { excluirClinicaAcao } from "../../acoes";

/** Aba própria para excluir (item E da lista A–L): confirmação digitando o nome + lixeira. */
export default async function ExcluirClinica({ params }: PageProps<"/clinicas/[id]/excluir">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  return (
    <Painel titulo="Excluir clínica" faixa="roxo" className="max-w-2xl">
      <Formulario
        acao={excluirClinicaAcao.bind(null, id)}
        textoBotao="Mandar para a lixeira"
        textoEnviando="Excluindo…"
        variante="perigo"
        confirmar={`Excluir ${c.nome}? O atendimento para na hora e o WhatsApp e o fluxo do n8n dela são apagados. Dá para restaurar por ${DIAS_NA_LIXEIRA} dias (com QR Code novo).`}
        className="space-y-3"
      >
        <ul className="list-disc space-y-1 pl-5 text-sm text-tinta-suave">
          <li>O atendimento para na hora.</li>
          <li>A instância do WhatsApp é desconectada e apagada na Evolution.</li>
          <li>A pasta e o fluxo dela são apagados no n8n.</li>
          <li>
            Ela fica {DIAS_NA_LIXEIRA} dias em <b>Controle → Lixeira</b>: dá para restaurar (com QR Code novo). Depois disso é
            apagada de vez, com as conversas.
          </li>
        </ul>
        <Campo rotulo={`Digite "${c.nome}" para confirmar`} name="confirmacao" required autoComplete="off" />
      </Formulario>
    </Painel>
  );
}
