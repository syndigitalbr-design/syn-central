import { Cabecalho, Painel } from "@/components/ui";

export default function Clinicas() {
  return (
    <>
      <Cabecalho titulo="Clínicas" descricao="Cada clínica, seu WhatsApp, o grupo do Telegram e a IA." />
      <Painel>
        <p className="text-tinta-suave">Nenhuma clínica cadastrada ainda.</p>
      </Painel>
    </>
  );
}
