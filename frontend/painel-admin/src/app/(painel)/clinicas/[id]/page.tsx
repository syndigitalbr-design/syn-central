import Link from "next/link";
import { CampoDinheiro } from "@/components/campo-dinheiro";
import { Formulario } from "@/components/formulario";
import { QuadroMontagem } from "@/components/montagem";
import { Campo, Painel, Selecao } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { NICHOS, STATUS_CLINICA } from "@/lib/clinicas";
import { contatoDaClinica, NOMES_ETAPA } from "@/lib/crm";
import { centavosParaCampo } from "@/lib/dinheiro";
import { dataHora } from "@/lib/formato";
import { ultimaMontagem } from "@/lib/provisao";
import { lerChave } from "@/lib/integracoes/chaves";
import { criarFichaCrm, excluirClinicaAcao, montarAgoraAcao, salvarDadosClinica, tentarDeNovoAcao } from "../acoes";

export default async function VisaoGeral({ params }: PageProps<"/clinicas/[id]">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const banco = await db();
  const [ficha, montagem, n8nUrl] = await Promise.all([
    contatoDaClinica(banco, id),
    ultimaMontagem(banco, { tipo: "clinica", id }),
    lerChave(banco, "N8N_URL"),
  ]);
  const linkFluxo = c.n8nFluxoId && n8nUrl ? `${n8nUrl.replace(/\/+$/, "")}/workflow/${c.n8nFluxoId}` : null;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Painel titulo="Dados da clínica" faixa="amarelo">
        <Formulario acao={salvarDadosClinica.bind(null, id)} textoBotao="Salvar dados" className="space-y-3">
          <Campo rotulo="Nome" name="nome" defaultValue={c.nome} required />
          <div className="grid gap-3 sm:grid-cols-2">
            <Selecao rotulo="Área" name="nicho" defaultValue={c.nicho} opcoes={NICHOS.map(([v, t]) => [v, t])} />
            <Selecao rotulo="Situação" name="status" defaultValue={c.status} opcoes={STATUS_CLINICA.map(([v, t]) => [v, t])} />
            <Campo rotulo="Responsável" name="responsavel" defaultValue={c.responsavel ?? ""} />
            <Campo rotulo="Telefone do responsável" name="telefone" inputMode="tel" defaultValue={c.telefone ?? ""} />
            <CampoDinheiro
              rotulo="Mensalidade (R$)"
              name="mensalidadeReais"
              defaultValue={centavosParaCampo(c.mensalidadeCentavos)}
              ajuda="Enquanto ativa, entra sozinha como receita no Dashboard."
            />
          </div>
          <p className="text-xs text-tinta-suave">
            Identificador interno: <code className="codigo">{c.slug}</code> (não muda; é usado no nome da conexão de WhatsApp).
          </p>
        </Formulario>
      </Painel>

      <div className="space-y-4">
        {/* etapas de montagem (Evolution, n8n…): aparece quando a clínica já passou por uma */}
        {montagem ? (
          <QuadroMontagem operacao={montagem.operacao} etapas={montagem.etapas} tentarDeNovo={tentarDeNovoAcao.bind(null, id)} />
        ) : (
          <Painel titulo="Montagem" faixa="verde">
            <Formulario acao={montarAgoraAcao.bind(null, id)} textoBotao="Montar agora" textoEnviando="Montando…" variante="secundario">
              <p className="text-sm text-tinta-suave">
                Esta clínica não foi montada pelo painel. “Montar agora” cria a instância do WhatsApp na Evolution, liga ao
                motor e cria a pasta e o fluxo dela no n8n.
              </p>
            </Formulario>
          </Painel>
        )}
        {linkFluxo && (
          <a href={linkFluxo} target="_blank" rel="noreferrer" className="botao botao-secundario px-3 py-1 text-sm">
            Configurar lógica no n8n
          </a>
        )}
        <Painel titulo="Na Operação" faixa="verde">
          {ficha ? (
            <div className="space-y-2 text-sm">
              <p>
                <span className="rounded-full bg-secundaria/30 px-2 font-bold">{NOMES_ETAPA[ficha.etapa]}</span>{" "}
                {ficha.origem && <span className="text-tinta-suave">veio por: {ficha.origem}</span>}
              </p>
              {ficha.notas.slice(0, 3).map((n) => (
                <p key={n.id} className="rounded-xl bg-superficie-2 px-3 py-1.5">
                  {n.texto} <span className="text-xs text-tinta-suave">({n.autor ?? "Sistema"}, {dataHora(n.criadoEm)})</span>
                </p>
              ))}
              <Link href={`/operacao/${ficha.id}`} className="botao botao-secundario px-3 py-1 text-sm">
                Abrir a ficha na Operação
              </Link>
            </div>
          ) : (
            <Formulario acao={criarFichaCrm.bind(null, id)} textoBotao="Criar ficha na Operação" textoEnviando="Criando…" variante="secundario">
              <p className="text-sm text-tinta-suave">
                Esta clínica foi cadastrada direto, sem passar pela Operação. Crie a ficha para guardar contatos e anotações dela.
              </p>
            </Formulario>
          )}
        </Painel>

        <Painel titulo="Excluir clínica" faixa="roxo">
          <Formulario
            acao={excluirClinicaAcao.bind(null, id)}
            textoBotao="Mandar para a lixeira"
            textoEnviando="Excluindo…"
            variante="perigo"
            confirmar={`Excluir ${c.nome}? O atendimento para na hora e o WhatsApp e o fluxo do n8n dela são apagados. Dá para restaurar por 30 dias (com QR Code novo).`}
            className="space-y-2"
          >
            <p className="text-sm text-tinta-suave">
              Vai para a lixeira (Controle → Lixeira) por 30 dias: o atendimento para na hora, a instância do WhatsApp é
              desconectada e apagada na Evolution, e a pasta e o fluxo dela são apagados no n8n. As conversas ficam guardadas
              até apagar de vez.
            </p>
            <Campo rotulo={`Digite "${c.nome}" para confirmar`} name="confirmacao" required autoComplete="off" />
          </Formulario>
        </Painel>
      </div>
    </div>
  );
}
