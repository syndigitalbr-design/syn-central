import { abertoAgora } from "@/lib/edicao";
import { CampoDinheiro } from "@/components/campo-dinheiro";
import { Formulario } from "@/components/formulario";
import { QuadroMontagem } from "@/components/montagem";
import { Campo, Painel, Selecao } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { NICHOS, STATUS_CLINICA } from "@/lib/clinicas";
import { centavosParaCampo } from "@/lib/dinheiro";
import { lerChave } from "@/lib/integracoes/chaves";
import { ultimaMontagem } from "@/lib/provisao";
import { montarAgoraAcao, salvarDadosClinica, tentarDeNovoAcao } from "../acoes";

/**
 * Visão geral enxuta (item E da lista A–L): só os dados básicos. O quadro de montagem só
 * aparece enquanto falta algo (ou deu erro); pronto, vira uma linha discreta.
 * Excluir fica na aba própria; a ficha da Operação não é mais criada daqui.
 */
export default async function VisaoGeral({ params }: PageProps<"/clinicas/[id]">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const banco = await db();
  const [montagem, n8nUrl] = await Promise.all([ultimaMontagem(banco, { tipo: "clinica", id }), lerChave(banco, "N8N_URL")]);
  const linkFluxo = c.n8nFluxoId && n8nUrl ? `${n8nUrl.replace(/\/+$/, "")}/workflow/${c.n8nFluxoId}` : null;
  const pronta = !!montagem && montagem.etapas.every((e) => e.status === "ok" || e.status === "pulada");

  return (
    <div className="grid max-w-4xl gap-4">
      <Painel titulo="Dados da clínica" faixa="amarelo">
        <Formulario acao={salvarDadosClinica.bind(null, id)} textoBotao="Salvar dados" className="space-y-3" versao={abertoAgora()}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Nome" name="nome" defaultValue={c.nome} required />
            <Selecao rotulo="Área" name="nicho" defaultValue={c.nicho} opcoes={NICHOS.map(([v, t]) => [v, t])} />
            <Campo rotulo="Responsável" name="responsavel" defaultValue={c.responsavel ?? ""} />
            <Campo rotulo="Telefone do responsável" name="telefone" inputMode="tel" defaultValue={c.telefone ?? ""} />
            <CampoDinheiro rotulo="Mensalidade (R$)" name="mensalidadeReais" defaultValue={centavosParaCampo(c.mensalidadeCentavos)} />
            <Selecao rotulo="Situação" name="status" defaultValue={c.status} opcoes={STATUS_CLINICA.map(([v, t]) => [v, t])} />
          </div>
        </Formulario>
      </Painel>

      {!montagem ? (
        <Painel titulo="Montagem" faixa="verde">
          <Formulario acao={montarAgoraAcao.bind(null, id)} textoBotao="Montar agora" textoEnviando="Montando…" variante="secundario">
            <p className="text-sm text-tinta-suave">
              Esta clínica não foi montada pelo painel. “Montar agora” cria a instância do WhatsApp na Evolution, liga ao motor
              e cria a pasta e o fluxo dela no n8n.
            </p>
          </Formulario>
        </Painel>
      ) : pronta ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-tinta-suave">
          <span>✅ WhatsApp e n8n montados ({c.whatsapp.instancia ?? "sem instância"}).</span>
          {linkFluxo && (
            <a href={linkFluxo} target="_blank" rel="noreferrer" className="font-bold text-tinta underline-offset-2 hover:underline">
              Configurar lógica no n8n ↗
            </a>
          )}
        </p>
      ) : (
        <QuadroMontagem operacao={montagem.operacao} etapas={montagem.etapas} tentarDeNovo={tentarDeNovoAcao.bind(null, id)} />
      )}
    </div>
  );
}
