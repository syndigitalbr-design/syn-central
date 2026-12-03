import Link from "next/link";
import { asc } from "drizzle-orm";
import { Formulario } from "@/components/formulario";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { admins, CANAIS_CRM, crmContatos } from "@/db/schema";
import { listarOpcoes } from "@/lib/opcoes";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_CANAL } from "@/lib/crm";
import { NOMES_RESULTADO } from "@/lib/crm-interacoes";
import {
  CANAIS_PROSPECCAO,
  COR_SITUACAO,
  type CanalProspeccao,
  funilDeProspeccao,
  type LinhaResumo,
  NOMES_CANAL_PROSPECCAO,
  NOMES_SITUACAO,
  SITUACOES,
} from "@/lib/crm-funil";
import { foneBonito } from "@/lib/prospeccao-ia";
import { listarCadencias } from "@/lib/crm-cadencias";
import { AbasOperacao } from "../abas";
import {
  acaoAdiar,
  acaoApagarLeads,
  acaoCadastroRapido,
  acaoColocarNaCadencia,
  acaoImportarLeads,
  acaoResponsavel,
  acaoResultadoRapido,
  acaoSalvarLeadsIa,
} from "../acoes";
import { ListaEmLote } from "../lote";
import { CadastroRapido, OndeProcurar } from "./minerar";
import { ColarNumeros } from "./colar-numeros";
import { LeadsComIa } from "./leads-ia";
import { BotoesRapidos, CanalDaVez } from "./funil";

const texto = (v: unknown) => (typeof v === "string" ? v : "");
const pct = (a: number, b: number) =>
  b ? `${Math.round((a / b) * 100)}%` : "—";
const LIMITE = 150;
const filtroCampo =
  "rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm";

/** Tabela de resultados (por canal ou por nicho). */
function Tabela({
  titulo,
  linhas,
  nomeDe,
  linkDe,
}: {
  titulo: string;
  linhas: LinhaResumo[];
  nomeDe: (k: string) => string;
  linkDe: (k: string) => string;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border-2 border-contorno bg-superficie">
      <table className="w-full min-w-[560px] text-sm">
        <thead className="bg-superficie-2 text-left text-xs text-tinta-suave">
          <tr>
            <th className="px-3 py-2">{titulo}</th>
            <th className="px-2 py-2 text-right">Leads</th>
            <th className="px-2 py-2 text-right">Tentativas</th>
            <th className="px-2 py-2 text-right">Responderam</th>
            <th className="px-2 py-2 text-right">Interessados</th>
            <th className="px-2 py-2 text-right">Reuniões</th>
            <th className="px-2 py-2 text-right">Fecharam</th>
            <th className="px-3 py-2 text-right">Sem interesse</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-linha">
          {linhas.map((r) => (
            <tr key={r.chave}>
              <td className="px-3 py-2 font-bold">
                <Link href={linkDe(r.chave)} className="hover:underline">
                  {nomeDe(r.chave)}
                </Link>
              </td>
              <td className="px-2 py-2 text-right">{r.leads}</td>
              <td className="px-2 py-2 text-right">{r.tentativas}</td>
              <td className="px-2 py-2 text-right">
                <b>{r.responderam}</b>{" "}
                <span className="text-xs text-tinta-suave">
                  {pct(r.responderam, r.contatados)}
                </span>
              </td>
              <td className="px-2 py-2 text-right">
                <b>{r.interessados}</b>{" "}
                <span className="text-xs text-tinta-suave">
                  {pct(r.interessados, r.contatados)}
                </span>
              </td>
              <td className="px-2 py-2 text-right">{r.reunioes}</td>
              <td className="px-2 py-2 text-right font-bold text-ok">
                {r.fechados}
              </td>
              <td className="px-3 py-2 text-right">{r.semInteresse}</td>
            </tr>
          ))}
          {linhas.length === 0 && (
            <tr>
              <td colSpan={8} className="px-3 py-3 text-tinta-suave">
                Nada ainda. Os números aparecem quando vocês registram os
                contatos.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

const linkDe = (v: string | null, tipo: "instagram" | "site") => {
  const t = v?.trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t)) return t;
  return tipo === "instagram"
    ? `https://instagram.com/${t.replace(/^@/, "").replace(/^(www\.)?instagram\.com\//i, "")}`
    : `https://${t}`;
};

/**
 * Operação → Prospecção (03/12/2026, refeita a pedido do Matheus):
 * 1. Leads com IA: o prompt pronto e o "colar a resposta" que padroniza e salva;
 * 2. o FUNIL: o que aconteceu com cada lead (situação), por nicho e por canal, com botões rápidos.
 * Os jeitos antigos de cadastrar (colar números, planilha, cadastro rápido, minerar) ficam guardados embaixo.
 */
export default async function Prospeccao({
  searchParams,
}: PageProps<"/operacao/prospeccao">) {
  await exigirAdmin();
  const sp = await searchParams;
  const filtro = {
    nicho: texto(sp.nicho),
    situacao: texto(sp.situacao),
    cidade: texto(sp.cidade),
    grupo: texto(sp.grupo),
    canal: texto(sp.canal),
    responsavel: texto(sp.resp),
    busca: texto(sp.busca),
  };
  const mais = sp.mais === "1";
  const banco = await db();
  const agora = new Date();
  const [funil, equipe, cadencias, areas, contatos] = await Promise.all([
    funilDeProspeccao(banco, filtro, agora),
    banco
      .select({ id: admins.id, nome: admins.nome })
      .from(admins)
      .orderBy(asc(admins.nome)),
    listarCadencias(banco).then((cs) =>
      cs.filter((c) => c.ativa).map((c) => ({ id: c.id, nome: c.nome })),
    ),
    listarOpcoes(banco, "area"),
    banco
      .select({
        e: crmContatos.empresa,
        n: crmContatos.nicho,
        c: crmContatos.cidade,
        w: crmContatos.whatsapp,
        t: crmContatos.telefone,
      })
      .from(crmContatos),
  ]);
  const nome = new Map(
    equipe.map((a) => [a.id, a.nome.trim().split(/\s+/)[0]]),
  );
  const nichos = [
    ...new Set([...areas.map((a) => a.nome), ...funil.opcoes.nichos]),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
  // para o prompt não repetir e para a prévia marcar quem já existe
  const jaTenho = contatos.map(
    (l) =>
      [
        l.e,
        l.n ?? "",
        l.c ?? "",
        (l.w || l.t || "").replace(/\D/g, "").slice(-9),
      ] as [string, string, string, string],
  );

  const link = (troca: Record<string, string>) => {
    const atual = {
      nicho: filtro.nicho,
      situacao: filtro.situacao,
      cidade: filtro.cidade,
      grupo: filtro.grupo,
      canal: filtro.canal,
      resp: filtro.responsavel,
      busca: filtro.busca,
    };
    const p = new URLSearchParams(
      Object.entries({ ...atual, ...troca }).filter(([, v]) => v),
    );
    const s = p.toString();
    return `/operacao/prospeccao${s ? `?${s}` : ""}#funil`;
  };
  const lista = funil.lista.slice(0, mais ? 1000 : LIMITE);
  const dias = (d: Date) => {
    const n = Math.floor((agora.getTime() - d.getTime()) / 86_400_000);
    return n <= 0 ? "hoje" : n === 1 ? "ontem" : `há ${n} dias`;
  };

  return (
    <>
      <Cabecalho
        titulo="Operação"
        descricao="Prospecção: traga leads com a IA e acompanhe o que aconteceu com cada um, por nicho e por canal."
      />
      <AbasOperacao atual="/operacao/prospeccao" />
      <div className="space-y-4">
        <Painel
          faixa="amarelo"
          titulo="Leads com IA"
          descricao="Monte o pedido, cole na IA, cole a resposta aqui. O painel arruma tudo no mesmo formato e não deixa repetir lead."
        >
          <LeadsComIa
            nichos={nichos}
            cidades={funil.opcoes.cidades}
            jaTenho={jaTenho}
            salvar={acaoSalvarLeadsIa}
          />
        </Painel>

        <details className="rounded-xl border-2 border-contorno bg-superficie">
          <summary className="cursor-pointer px-4 py-3 font-bold">
            Outros jeitos de cadastrar (colar números, cadastro rápido,
            planilha, minerar)
          </summary>
          <div className="space-y-4 p-4 pt-0">
            <Painel
              faixa="verde"
              titulo="Colar números"
              descricao="Cole uma lista grande de números do jeito que estiver. Cada um vira um botão que abre o WhatsApp. Dê um nome de grupo para salvar todos como leads."
            >
              <ColarNumeros cadastrar={acaoCadastroRapido} />
            </Painel>
            <Painel
              titulo="Minerar leads"
              descricao="Ache leads pelo nicho e pela cidade e trabalhe um por vez na sessão de prospecção."
            >
              <OndeProcurar />
            </Painel>
            <Painel
              titulo="Cadastro rápido"
              descricao="Uma linha por lead. Cidade, nicho e origem de cima valem para as linhas que ficarem em branco."
            >
              <CadastroRapido
                canais={CANAIS_CRM.map((c) => [c, NOMES_CANAL[c]])}
                cadastrar={acaoCadastroRapido}
                nichos={nichos}
              />
            </Painel>
            <Painel
              titulo="Importar planilha"
              descricao="CSV com uma coluna por informação. A primeira linha tem os nomes: empresa (obrigatória), contato, whatsapp, instagram, site, cidade, bairro, nicho, porque, origem."
            >
              <Formulario
                acao={acaoImportarLeads}
                textoBotao="Importar"
                textoEnviando="Importando…"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="file"
                    name="arquivo"
                    accept=".csv,text/csv"
                    required
                    className="text-sm"
                  />
                  <label className="flex items-center gap-2 text-sm">
                    Canal de origem
                    <select
                      name="canal"
                      defaultValue="outro"
                      className={filtroCampo}
                    >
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
          </div>
        </details>

        <section id="funil" className="scroll-mt-4 space-y-4">
          <Painel
            faixa="roxo"
            titulo="Funil de prospecção"
            descricao="O que aconteceu com cada lead. Clique num nicho ou numa situação para filtrar."
          >
            <form
              action="/operacao/prospeccao#funil"
              className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6"
            >
              {filtro.nicho && (
                <input type="hidden" name="nicho" value={filtro.nicho} />
              )}
              {filtro.situacao && (
                <input type="hidden" name="situacao" value={filtro.situacao} />
              )}
              <input
                name="busca"
                defaultValue={filtro.busca}
                placeholder="Buscar nome, número, bairro…"
                className={`${filtroCampo} lg:col-span-2`}
              />
              <select
                name="cidade"
                defaultValue={filtro.cidade}
                className={filtroCampo}
              >
                <option value="">Todas as cidades</option>
                {funil.opcoes.cidades.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                name="grupo"
                defaultValue={filtro.grupo}
                className={filtroCampo}
              >
                <option value="">Todos os grupos</option>
                {funil.opcoes.grupos.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                name="canal"
                defaultValue={filtro.canal}
                className={filtroCampo}
              >
                <option value="">Qualquer canal</option>
                {CANAIS_PROSPECCAO.map((c) => (
                  <option key={c} value={c}>
                    Contatado por {NOMES_CANAL_PROSPECCAO[c]}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <select
                  name="resp"
                  defaultValue={filtro.responsavel}
                  className={`${filtroCampo} min-w-0 flex-1`}
                >
                  <option value="">Toda a equipe</option>
                  {equipe.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nome.split(/\s+/)[0]}
                    </option>
                  ))}
                </select>
                <button className="rounded-full border-2 border-contorno bg-acao px-3 py-1.5 text-sm font-bold text-acao-texto">
                  Filtrar
                </button>
              </div>
            </form>

            <div className="mb-3 flex flex-wrap gap-2 text-sm">
              <Link
                href={link({ nicho: "" })}
                className={`rounded-full border-2 px-3 py-1 font-bold ${!filtro.nicho ? "border-contorno bg-acao text-acao-texto" : "border-linha-forte"}`}
              >
                Todos os nichos (
                {funil.porNicho.reduce((s, n) => s + n.leads, 0)})
              </Link>
              {funil.porNicho
                .filter((n) => n.chave !== "Sem nicho")
                .map((n) => (
                  <Link
                    key={n.chave}
                    href={link({ nicho: n.chave })}
                    className={`rounded-full border-2 px-3 py-1 font-bold ${filtro.nicho.toLowerCase() === n.chave.toLowerCase() ? "border-contorno bg-acao text-acao-texto" : "border-linha-forte"}`}
                  >
                    {n.chave} ({n.leads})
                  </Link>
                ))}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Link
                href={link({ situacao: "" })}
                className={`rounded-xl border-2 p-2.5 ${!filtro.situacao ? "border-contorno shadow-[3px_3px_0_var(--sombra)]" : "border-linha"}`}
              >
                <p className="text-xs font-bold text-tinta-suave">Todos</p>
                <p className="text-2xl font-black">{funil.total}</p>
              </Link>
              {SITUACOES.filter(
                (s) => s !== "perdido" || funil.contagem.perdido > 0,
              ).map((s) => (
                <Link
                  key={s}
                  href={link({ situacao: filtro.situacao === s ? "" : s })}
                  className={`rounded-xl border-2 p-2.5 ${filtro.situacao === s ? "border-contorno shadow-[3px_3px_0_var(--sombra)]" : "border-linha"}`}
                >
                  <p
                    className={`inline-block rounded-full px-2 text-xs font-bold ${COR_SITUACAO[s]}`}
                  >
                    {NOMES_SITUACAO[s]}
                  </p>
                  <p className="text-2xl font-black">{funil.contagem[s]}</p>
                </Link>
              ))}
            </div>
          </Painel>

          <div className="grid gap-4 2xl:grid-cols-2">
            <Tabela
              titulo="Por canal"
              linhas={funil.porCanal}
              nomeDe={(k) => NOMES_CANAL_PROSPECCAO[k as CanalProspeccao] ?? k}
              linkDe={(k) => link({ canal: k })}
            />
            <Tabela
              titulo="Por nicho"
              linhas={funil.porNicho}
              nomeDe={(k) => k}
              linkDe={(k) => link({ nicho: k === "Sem nicho" ? "" : k })}
            />
          </div>
          <p className="text-xs text-tinta-suave">
            &quot;Responderam&quot; e &quot;Interessados&quot; em % de quem foi
            contatado. No canal, cada lead conta uma vez em cada canal usado com
            ele. &quot;Não respondeu&quot; = 2 dias sem resposta depois do
            último contato.
          </p>

          <Painel
            titulo={`${filtro.situacao ? (NOMES_SITUACAO[filtro.situacao as (typeof SITUACOES)[number]] ?? "Leads") : "Leads"}${filtro.nicho ? ` · ${filtro.nicho}` : ""} (${funil.lista.length})`}
            descricao="Primeiro quem respondeu e quem precisa de ação. Escolha o canal em cima e clique no que aconteceu. Marque vários para dividir na equipe, adiar, pôr numa cadência ou apagar."
          >
            <div className="mb-3">
              <CanalDaVez />
            </div>
            {lista.length === 0 ? (
              <p className="text-tinta-suave">
                Nenhum lead aqui. Traga leads com a IA lá em cima.
              </p>
            ) : (
              <ListaEmLote
                equipe={equipe}
                adiar={acaoAdiar}
                responsavel={acaoResponsavel}
                cadencias={cadencias}
                colocar={acaoColocarNaCadencia}
                apagar={acaoApagarLeads}
                itens={lista.map((l) => {
                  const fone = (l.whatsapp || l.telefone || "")
                    .replace(/\D/g, "")
                    .replace(/^55(\d{10,11})$/, "$1");
                  const insta = linkDe(l.instagram, "instagram");
                  return {
                    id: l.id,
                    conteudo: (
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link
                            href={`/operacao?lead=${l.id}`}
                            className="font-bold hover:underline"
                          >
                            {l.empresa}
                          </Link>
                          <span
                            className={`rounded-full px-2 text-xs font-bold ${COR_SITUACAO[l.situacao]}`}
                          >
                            {NOMES_SITUACAO[l.situacao]}
                          </span>
                          <span className="text-xs text-tinta-suave">
                            {[
                              l.nicho,
                              [l.cidade, l.bairro].filter(Boolean).join(" · "),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                            {l.responsavelId
                              ? ` · ${nome.get(l.responsavelId) ?? "—"}`
                              : ""}
                          </span>
                          {fone && (
                            <a
                              href={`https://wa.me/55${fone}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-bold underline"
                            >
                              {foneBonito(fone)}
                            </a>
                          )}
                          {insta && (
                            <a
                              href={insta}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-bold underline"
                            >
                              Instagram
                            </a>
                          )}
                        </div>
                        {l.porque && <p className="text-xs">💡 {l.porque}</p>}
                        <p className="text-xs text-tinta-suave">
                          {l.ultimo
                            ? `Último contato ${dias(l.ultimo.data)} por ${NOMES_CANAL_PROSPECCAO[l.ultimo.tipo as CanalProspeccao] ?? l.ultimo.tipo}${l.ultimo.resultado ? ` (${NOMES_RESULTADO[l.ultimo.resultado]})` : ""} · ${l.tentativas} ${l.tentativas === 1 ? "tentativa" : "tentativas"}${l.canais.length > 1 ? ` · canais: ${l.canais.map((c) => NOMES_CANAL_PROSPECCAO[c]).join(", ")}` : ""}`
                            : `Ainda não foi contatado · cadastrado ${dias(l.criadoEm)}`}
                          {l.origem ? ` · grupo ${l.origem}` : ""}
                        </p>
                        <BotoesRapidos
                          id={l.id}
                          registrar={acaoResultadoRapido}
                        />
                      </div>
                    ),
                  };
                })}
              />
            )}
            {funil.lista.length > lista.length && (
              <p className="mt-3 text-sm">
                Mostrando {lista.length} de {funil.lista.length}.{" "}
                <Link
                  href={link({ mais: "1" })}
                  className="font-bold underline"
                >
                  Mostrar até 1000
                </Link>{" "}
                ou use os filtros.
              </p>
            )}
          </Painel>
        </section>
      </div>
    </>
  );
}
