import Link from "next/link";
import { asc } from "drizzle-orm";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { admins, CANAIS_CRM } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_CANAL, NOMES_ETAPA } from "@/lib/crm";
import { leadsDaProspeccao } from "@/lib/crm-hoje";
import { AbasOperacao } from "../abas";
import { acaoAdiar, acaoApagarLeads, acaoCadastroRapido, acaoColocarNaCadencia, acaoImportarLeads, acaoResponsavel } from "../acoes";
import { ListaEmLote } from "../lote";
import { CadastroRapido, OndeProcurar } from "./minerar";
import { listarCadencias } from "@/lib/crm-cadencias";

/** Operação → Prospecção (etapa 4): importar leads de planilha e trabalhar a lista fria em lote. */
export default async function Prospeccao() {
  await exigirAdmin();
  const banco = await db();
  const [leads, equipe, cadencias] = await Promise.all([
    leadsDaProspeccao(banco),
    banco.select({ id: admins.id, nome: admins.nome }).from(admins).orderBy(asc(admins.nome)),
    listarCadencias(banco).then((cs) => cs.filter((c) => c.ativa).map((c) => ({ id: c.id, nome: c.nome }))),
  ]);
  const nome = new Map(equipe.map((a) => [a.id, a.nome.trim().split(/\s+/)[0]]));

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Prospecção: a lista de leads frios. Importe de uma planilha e trabalhe vários de uma vez." />
      <AbasOperacao atual="/operacao/prospeccao" />
      <div className="space-y-4">
        <Painel faixa="amarelo" titulo="Minerar leads" descricao="Ache leads pelo nicho e pela cidade, cadastre vários de uma vez e trabalhe um por vez na sessão de prospecção.">
          <OndeProcurar />
        </Painel>
        <Painel titulo="Cadastro rápido" descricao="Uma linha por lead. Cidade, nicho e origem de cima valem para as linhas que ficarem em branco.">
          <CadastroRapido canais={CANAIS_CRM.map((c) => [c, NOMES_CANAL[c]])} cadastrar={acaoCadastroRapido} />
        </Painel>
        <Painel
          faixa="verde"
          titulo="Importar planilha"
          descricao="Arquivo .csv (no Excel ou Google Planilhas: Arquivo → Salvar/Baixar como CSV). Primeira linha com os nomes das colunas."
        >
          <Formulario acao={acaoImportarLeads} textoBotao="Importar" textoEnviando="Importando…">
            <p className="text-sm">
              Colunas aceitas: <b>empresa</b> (obrigatória), contato, telefone, whatsapp, email, instagram, site, cidade, nicho, origem. Quem já existe
              (mesmo telefone, e-mail ou nome) fica de fora.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <input type="file" name="arquivo" accept=".csv,text/csv" required className="text-sm" />
              <label className="flex items-center gap-2 text-sm">
                Canal de origem
                <select name="canal" defaultValue="outro" className="rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm">
                  {CANAIS_CRM.map((c) => (
                    <option key={c} value={c}>
                      {NOMES_CANAL[c]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </Formulario>
        </Painel>

        <Painel faixa="roxo" titulo={`Lista de prospecção (${leads.length})`} descricao="Leads frios e em primeiro contato, dos mais antigos para os mais novos.">
          {leads.length === 0 ? (
            <p className="text-tinta-suave">Nenhum lead frio ainda. Importe uma planilha acima ou crie no Pipeline.</p>
          ) : (
            <ListaEmLote
              equipe={equipe}
              adiar={acaoAdiar}
              responsavel={acaoResponsavel}
              cadencias={cadencias}
              colocar={acaoColocarNaCadencia}
              apagar={acaoApagarLeads}
              itens={leads.map((l) => ({
                id: l.id,
                conteudo: (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <Link href={`/operacao?lead=${l.id}`} className="font-bold hover:underline">
                      {l.empresa}
                    </Link>
                    <span className="text-xs text-tinta-suave">
                      {NOMES_ETAPA[l.etapa]}
                      {l.canalOrigem ? ` · ${NOMES_CANAL[l.canalOrigem]}` : ""}
                      {l.whatsapp || l.telefone ? ` · ${l.whatsapp || l.telefone}` : ""}
                      {l.responsavelId ? ` · ${nome.get(l.responsavelId) ?? "—"}` : ""}
                    </span>
                  </div>
                ),
              }))}
            />
          )}
        </Painel>
      </div>
    </>
  );
}
