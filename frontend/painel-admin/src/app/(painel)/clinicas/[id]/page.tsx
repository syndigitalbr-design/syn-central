import { abertoAgora } from "@/lib/edicao";
import { CampoDinheiro } from "@/components/campo-dinheiro";
import { Formulario } from "@/components/formulario";
import { QuadroMontagem } from "@/components/montagem";
import { Campo, Painel, Selecao } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { STATUS_CLINICA } from "@/lib/clinicas";
import { nomesDasOpcoes } from "@/lib/opcoes";
import { centavosParaCampo } from "@/lib/dinheiro";
import { lerChave } from "@/lib/integracoes/chaves";
import { lerImplantacao } from "@/lib/financeiro-clinica";
import { ultimaMontagem } from "@/lib/provisao";
import { montarAgoraAcao, salvarDadosClinica, tentarDeNovoAcao } from "../acoes";

/**
 * Visão geral enxuta (item E da lista A–L): os dados básicos e, embaixo, o quadro da montagem
 * (painel → Evolution → n8n) atualizando ao vivo.
 * Excluir fica na aba própria; a ficha da Operação não é mais criada daqui.
 */
export default async function VisaoGeral({ params }: PageProps<"/clinicas/[id]">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const banco = await db();
  const areas = (await nomesDasOpcoes(banco)).da("area");
  const [implantacao, montagem, n8nUrl] = await Promise.all([lerImplantacao(banco, id), ultimaMontagem(banco, { tipo: "clinica", id }), lerChave(banco, "N8N_URL")]);
  const linkFluxo = c.n8nFluxoId && n8nUrl ? `${n8nUrl.replace(/\/+$/, "")}/workflow/${c.n8nFluxoId}` : null;
  const pronta = !!montagem && montagem.etapas.every((e) => e.status === "ok" || e.status === "pulada");

  return (
    <div className="grid max-w-4xl gap-4">
      <Painel titulo="Dados do cliente" faixa="amarelo">
        <Formulario acao={salvarDadosClinica.bind(null, id)} textoBotao="Salvar dados" className="space-y-3" versao={abertoAgora()}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Nome da empresa" name="nome" defaultValue={c.nome} required />
            <Selecao rotulo="Área" name="nicho" defaultValue={c.nicho} opcoes={areas.map((o) => [o.valor, o.nome])} />
            <Campo rotulo="Responsável" name="responsavel" defaultValue={c.responsavel ?? ""} />
            <Campo rotulo="Telefone do responsável" name="telefone" inputMode="tel" defaultValue={c.telefone ?? ""} />
            <CampoDinheiro rotulo="Mensalidade (R$)" name="mensalidadeReais" defaultValue={centavosParaCampo(c.mensalidadeCentavos)} ajuda="Todo mês. Vazio ou 0 = não cobra." />
            <Selecao rotulo="Situação" name="status" defaultValue={c.status} opcoes={STATUS_CLINICA.map(([v, t]) => [v, t])} />
            {/* 28/12/2026: cobrança única do começo; entra no Dashboard no dia do pagamento */}
            <CampoDinheiro rotulo="Implantação (R$)" name="implantacaoReais" defaultValue={centavosParaCampo(implantacao?.valor ?? 0)} ajuda="Paga uma vez só, no começo." />
            <Campo rotulo="Implantação paga em" name="implantacaoPagaEm" type="date" defaultValue={implantacao?.pagoEm ?? ""} ajuda="Vazio = ainda a receber." />
          </div>
        </Formulario>
      </Painel>

      {!montagem ? (
        <Painel titulo="Montagem" faixa="verde">
          <Formulario acao={montarAgoraAcao.bind(null, id)} textoBotao="Montar agora" textoEnviando="Montando…" variante="secundario">
            <p className="text-sm text-tinta-suave">
              Este cliente não foi montado pelo painel. “Montar agora” cria a instância do WhatsApp na Evolution, liga ao motor
              e cria a pasta e o fluxo dele no n8n.
            </p>
          </Formulario>
        </Painel>
      ) : (
        <div className="space-y-2">
          {/* sempre o quadro inteiro, ao vivo: painel → Evolution → n8n, cada etapa com ✅ / ⏳ / ❌ */}
          <QuadroMontagem operacao={montagem.operacao} etapas={montagem.etapas} tentarDeNovo={tentarDeNovoAcao.bind(null, id)} />
          {pronta && linkFluxo && (
            <a href={linkFluxo} target="_blank" rel="noreferrer" className="inline-block text-sm font-bold underline-offset-2 hover:underline">
              Configurar lógica no n8n ↗
            </a>
          )}
        </div>
      )}
    </div>
  );
}
