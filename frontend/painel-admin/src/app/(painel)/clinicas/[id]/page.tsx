import { Formulario } from "@/components/formulario";
import { Campo, Painel, Selecao } from "@/components/ui";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { NICHOS, STATUS_CLINICA } from "@/lib/clinicas";
import { salvarDadosClinica } from "../acoes";

export default async function VisaoGeral({ params }: PageProps<"/clinicas/[id]">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  return (
    <Painel titulo="Dados da clínica" className="max-w-2xl">
      <Formulario acao={salvarDadosClinica.bind(null, id)} textoBotao="Salvar dados">
        <Campo rotulo="Nome" name="nome" defaultValue={c.nome} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Selecao rotulo="Área" name="nicho" defaultValue={c.nicho} opcoes={NICHOS.map(([v, t]) => [v, t])} />
          <Selecao rotulo="Situação" name="status" defaultValue={c.status} opcoes={STATUS_CLINICA.map(([v, t]) => [v, t])} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Responsável" name="responsavel" defaultValue={c.responsavel ?? ""} />
          <Campo rotulo="Telefone do responsável" name="telefone" defaultValue={c.telefone ?? ""} />
        </div>
        <Campo
          rotulo="Mensalidade (R$)"
          name="mensalidadeReais"
          inputMode="decimal"
          defaultValue={(c.mensalidadeCentavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
          ajuda="Quanto a clínica paga por mês. Enquanto ela estiver ativa, entra sozinho como receita no Dashboard."
          className="max-w-xs"
        />
        <p className="text-sm text-tinta-suave">
          Identificador interno: <code className="codigo">{c.slug}</code> (não muda, é usado no nome do WhatsApp).
        </p>
      </Formulario>
    </Painel>
  );
}
