import { CampoDinheiro } from "@/components/campo-dinheiro";
import { AreaTexto, Campo, Selecao } from "@/components/ui";
import { centavosParaCampo } from "@/lib/dinheiro";
import { ETAPAS_CRM } from "@/db/schema";
import { NOMES_ETAPA } from "@/lib/crm";

type Valores = {
  empresa?: string;
  responsavel?: string | null;
  telefone?: string | null;
  email?: string | null;
  nicho?: string | null;
  cidade?: string | null;
  bairro?: string | null;
  porque?: string | null;
  origem?: string | null;
  etapa?: string;
  valorMensalCentavos?: number;
  proximoContato?: string | null;
  observacoes?: string | null;
};

/** Os campos do contato (usados no cadastro e na ficha). */
export function CamposContato({ v = {} }: { v?: Valores }) {
  return (
    <div className="space-y-3">
      <Campo rotulo="Empresa / cliente" name="empresa" required defaultValue={v.empresa ?? ""} placeholder="Ex.: Clínica Sorriso" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Responsável" name="responsavel" defaultValue={v.responsavel ?? ""} />
        <Campo rotulo="Telefone / WhatsApp" name="telefone" inputMode="tel" defaultValue={v.telefone ?? ""} placeholder="(11) 99999-9999" />
        <Campo rotulo="E-mail" name="email" type="email" defaultValue={v.email ?? ""} />
        <Campo rotulo="Área" name="nicho" defaultValue={v.nicho ?? ""} placeholder="Odonto, estética, fisio…" />
        <Campo rotulo="Cidade" name="cidade" defaultValue={v.cidade ?? ""} />
        <Campo rotulo="Bairro" name="bairro" defaultValue={v.bairro ?? ""} />
        <Campo rotulo="Como chegou" name="origem" defaultValue={v.origem ?? ""} placeholder="Indicação, Instagram…" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Selecao rotulo="Etapa" name="etapa" defaultValue={v.etapa ?? "lead_frio"} opcoes={ETAPAS_CRM.map((e) => [e, NOMES_ETAPA[e]])} />
        <CampoDinheiro
          rotulo="Mensalidade (R$)"
          name="valorMensal"
          defaultValue={centavosParaCampo(v.valorMensalCentavos)}
          placeholder="497,00"
        />
        <Campo rotulo="Próximo contato" name="proximoContato" type="date" defaultValue={v.proximoContato ?? ""} />
      </div>
      <Campo rotulo="Por que é um bom lead" name="porque" defaultValue={v.porque ?? ""} placeholder="Ex.: 800 avaliações, preço alto, atende com hora marcada" />
      <AreaTexto rotulo="Observações" name="observacoes" rows={3} defaultValue={v.observacoes ?? ""} />
    </div>
  );
}
