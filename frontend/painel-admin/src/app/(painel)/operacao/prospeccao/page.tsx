import Link from "next/link";
import { asc } from "drizzle-orm";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { admins, CANAIS_CRM, crmContatos } from "@/db/schema";
import { listarOpcoes } from "@/lib/opcoes";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_CANAL, NOMES_ETAPA } from "@/lib/crm";
import { leadsDaProspeccao } from "@/lib/crm-hoje";
import { AbasOperacao } from "../abas";
import { acaoAdiar, acaoApagarLeads, acaoCadastroRapido, acaoColocarNaCadencia, acaoImportarLeads, acaoResponsavel } from "../acoes";
import { ListaEmLote } from "../lote";
import { CadastroRapido, OndeProcurar } from "./minerar";
import { ColarNumeros } from "./colar-numeros";
import { listarCadencias } from "@/lib/crm-cadencias";

/** Operação → Prospecção (etapa 4): importar leads de planilha e trabalhar a lista fria em lote. */
export default async function Prospeccao({ searchParams }: PageProps<"/operacao/prospeccao">) {
  await exigirAdmin();
  const sp = await searchParams;
  const grupo = typeof sp.grupo === "string" ? sp.grupo : "";
  const banco = await db();
  const [todos, equipe, cadencias, areas, usados] = await Promise.all([
    leadsDaProspeccao(banco),
    banco.select({ id: admins.id, nome: admins.nome }).from(admins).orderBy(asc(admins.nome)),
    listarCadencias(banco).then((cs) => cs.filter((c) => c.ativa).map((c) => ({ id: c.id, nome: c.nome }))),
    listarOpcoes(banco, "area"),
    banco.selectDistinct({ n: crmContatos.nicho }).from(crmContatos),
  ]);
  // nichos que já temos: as áreas dos clientes e os já usados nos leads
  const nichos = [...new Set([...areas.map((a) => a.nome), ...usados.map((u) => u.n?.trim() ?? "")].filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const linkDe = (v: string | null, tipo: "instagram" | "site") => {
    const t = v?.trim();
    if (!t) return null;
    if (/^https?:\/\//i.test(t)) return t;
    return tipo === "instagram" ? `https://instagram.com/${t.replace(/^@/, "").replace(/^(www\.)?instagram\.com\//i, "")}` : `https://${t}`;
  };
  const nome = new Map(equipe.map((a) => [a.id, a.nome.trim().split(/\s+/)[0]]));
  // grupos (03/12/2026): a "origem" de cada lead vira um grupo que dá para filtrar
  const grupos = new Map<string, number>();
  for (const l of todos) if (l.origem?.trim()) grupos.set(l.origem.trim(), (grupos.get(l.origem.trim()) ?? 0) + 1);
  const leads = grupo ? todos.filter((l) => l.origem?.trim() === grupo) : todos;

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Prospecção: a lista de leads frios. Importe de uma planilha e trabalhe vários de uma vez." />
      <AbasOperacao atual="/operacao/prospeccao" />
      <div className="space-y-4">
        <Painel faixa="verde" titulo="Colar números" descricao="Cole uma lista grande de números do jeito que estiver. Cada um vira um botão que abre o WhatsApp. Dê um nome de grupo para salvar todos como leads.">
          <ColarNumeros cadastrar={acaoCadastroRapido} />
        </Painel>
        <Painel faixa="amarelo" titulo="Minerar leads" descricao="Ache leads pelo nicho e pela cidade, cadastre vários de uma vez e trabalhe um por vez na sessão de prospecção.">
          <OndeProcurar />
        </Painel>
        <Painel titulo="Cadastro rápido" descricao="Uma linha por lead. Cidade, nicho e origem de cima valem para as linhas que ficarem em branco.">
          <CadastroRapido canais={CANAIS_CRM.map((c) => [c, NOMES_CANAL[c]])} cadastrar={acaoCadastroRapido} nichos={nichos} />
        </Painel>
        <Painel
          faixa="verde"
          titulo="Importar planilha"
          descricao="Para cadastrar muitos leads de uma vez, a partir de uma planilha do Excel ou do Google Planilhas."
        >
          <Formulario acao={acaoImportarLeads} textoBotao="Importar" textoEnviando="Importando…">
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              <li>
                Monte a planilha com uma coluna por informação. A primeira linha tem os nomes: <b>empresa</b> (a única obrigatória), contato, telefone, whatsapp,
                email, instagram, site, cidade, nicho, origem.{" "}
                <a href={`data:text/csv;charset=utf-8,${encodeURIComponent("empresa,contato,whatsapp,instagram,site,cidade,nicho\nClínica Exemplo,Ana,15999990000,@clinicaexemplo,clinicaexemplo.com.br,Sorocaba,Odontologia\n")}`} download="modelo-leads.csv" className="font-bold underline">
                  Baixar um modelo pronto
                </a>
              </li>
              <li>Salve como CSV: no Excel, Arquivo → Salvar como → CSV; no Google Planilhas, Arquivo → Fazer download → CSV.</li>
              <li>Escolha o arquivo abaixo e clique em Importar. Quem já existe (mesmo telefone, e-mail ou nome) fica de fora e aparece no aviso.</li>
            </ol>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="file"
                name="arquivo"
                accept=".csv,text/csv"
                required
                className="text-sm file:mr-3 file:cursor-pointer file:rounded-full file:border-2 file:border-contorno file:bg-acao file:px-4 file:py-2 file:font-bold file:text-[#211d3a] file:shadow-[3px_3px_0_var(--sombra)] hover:file:-translate-y-0.5 active:file:translate-y-0.5 active:file:shadow-none"
              />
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

        <Painel faixa="roxo" titulo={`Lista de prospecção (${leads.length})`} descricao="Todos os leads que ainda não responderam (frios e em primeiro contato), dos mais antigos para os mais novos. Marque vários para, de uma vez: dividir entre a equipe, adiar o contato, colocar numa cadência de mensagens ou apagar. Clique no nome para abrir a ficha.">
          {grupos.size > 0 && (
            <div className="mb-3 flex flex-wrap gap-2 text-sm">
              <Link href="/operacao/prospeccao" className={`rounded-full border-2 px-3 py-1 font-bold ${!grupo ? "border-contorno bg-acao text-acao-texto" : "border-linha-forte"}`}>
                Todos ({todos.length})
              </Link>
              {[...grupos.entries()]
                .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
                .map(([g, n]) => (
                  <Link
                    key={g}
                    href={`/operacao/prospeccao?grupo=${encodeURIComponent(g)}`}
                    className={`rounded-full border-2 px-3 py-1 font-bold ${grupo === g ? "border-contorno bg-acao text-acao-texto" : "border-linha-forte"}`}
                  >
                    {g} ({n})
                  </Link>
                ))}
            </div>
          )}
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
                      {l.origem ? ` · ${l.origem}` : ""}
                      {(l.whatsapp || l.telefone) && (
                        <a href={`https://wa.me/${(l.whatsapp || l.telefone)!.replace(/\D/g, "").replace(/^(?!55)(\d{10,11})$/, "55$1")}`} target="_blank" rel="noopener noreferrer" className="ml-1.5 font-bold text-tinta underline">
                          {l.whatsapp || l.telefone}
                        </a>
                      )}
                      {l.responsavelId ? ` · ${nome.get(l.responsavelId) ?? "—"}` : ""}
                      {linkDe(l.instagram, "instagram") && (
                        <a href={linkDe(l.instagram, "instagram")!} target="_blank" rel="noopener noreferrer" className="ml-1.5 font-bold text-tinta underline">
                          Instagram
                        </a>
                      )}
                      {linkDe(l.site, "site") && (
                        <a href={linkDe(l.site, "site")!} target="_blank" rel="noopener noreferrer" className="ml-1.5 font-bold text-tinta underline">
                          Site
                        </a>
                      )}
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
