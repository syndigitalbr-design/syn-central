import Link from "next/link";
import { asc } from "drizzle-orm";
import { Columns3, Plus, Search, Table2 } from "lucide-react";
import { Cabecalho } from "@/components/ui";
import { db } from "@/db";
import { admins, CANAIS_CRM, ETAPAS_CRM, TEMPERATURAS_CRM } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth/sessao";
import {
  diasSemContato,
  type Etapa,
  estaAtrasado,
  lerConfigCrm,
  listarContatos,
  NOMES_CANAL,
  NOMES_ETAPA,
  NOMES_TEMPERATURA,
  resumoCrm,
  situacaoDasClinicas,
} from "@/lib/crm";
import { nomeStatus } from "@/lib/rotulos";
import { reais } from "@/lib/formato";
import { hojeBrasilia } from "@/lib/periodo";
import { QuadroOperacao } from "./quadro";
import { AbasOperacao } from "./abas";
import { AtalhosOperacao } from "./atalhos";
import { GavetaLead } from "./lead";
import { PedidosDoSite } from "./pedidos-site";
import { pedidosDoSiteEsperando } from "@/lib/site/pedidos";
import { linhaDoTempo } from "@/lib/crm-interacoes";
import { listarCadencias, listarModelos, preencherModelo } from "@/lib/crm-cadencias";
import { propostaParada } from "@/lib/crm-hoje";
import { janela } from "@/lib/crm-metas";


const texto = (v: unknown) => (typeof v === "string" ? v : "");
const dataHora = (d: Date | null) =>
  d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

export default async function Operacao({ searchParams }: PageProps<"/operacao">) {
  await exigirAdmin();
  const sp = await searchParams;
  const filtro = { busca: texto(sp.busca), responsavel: texto(sp.responsavel), canal: texto(sp.canal), temperatura: texto(sp.temperatura) };
  const tabela = sp.ver === "tabela";
  const leadAberto = texto(sp.lead);
  const banco = await db();
  const hoje = hojeBrasilia(new Date());
  const agora = new Date();
  const [todosContatos, r, situacoes, equipe, config, pedidosSite] = await Promise.all([
    listarContatos(banco, filtro),
    resumoCrm(banco),
    situacaoDasClinicas(banco),
    banco.select({ id: admins.id, nome: admins.nome }).from(admins).orderBy(asc(admins.nome)),
    lerConfigCrm(banco),
    pedidosDoSiteEsperando(banco),
  ]);
  // ?parado=proposta (vem do Dashboard, 04/12/2026): só as propostas sem contato há mais de 7 dias
  const parado = sp.parado === "proposta";
  const contatos = parado ? todosContatos.filter((c) => propostaParada(c, agora)) : todosContatos;
  // o Kanban começa em "Primeiro contato feito"; os leads frios viram um resumo que leva à Prospecção
  const frios = contatos.filter((c) => c.etapa === "lead_frio");
  const inicioSemana = janela("semana", agora).de;
  const friosSemana = frios.filter((c) => c.criadoEm >= inicioSemana).length;
  // lead que pediu contato pelo site e ninguém chamou ainda: destaque no quadro e na tabela
  const esperandoDesde = new Map(pedidosSite.map((p) => [p.contatoId, p.desde]));
  const nomeEquipe = new Map(equipe.map((a) => [a.id, a.nome.trim().split(/\s+/)[0]]));
  const temFiltro = Object.values(filtro).some(Boolean);
  // ficha aberta ao lado (?lead=<id>): busca a linha do tempo dela
  const aberto = leadAberto ? contatos.find((c) => c.id === leadAberto) : undefined;
  const [linhas, modelos, cadencias] = aberto
    ? await Promise.all([linhaDoTempo(banco, aberto.id), listarModelos(banco), listarCadencias(banco)])
    : [[], [], []];
  const extrasGaveta = aberto
    ? {
        modelos: modelos.map((m) => ({ id: m.id, canal: m.canal, nome: m.nome, texto: preencherModelo(m.texto, aberto) })),
        cadencias: cadencias.filter((c) => c.ativa).map((c) => ({ id: c.id, nome: c.nome })),
      }
    : { modelos: [], cadencias: [] };
  const link = (extra: Record<string, string>) => {
    const p = new URLSearchParams(Object.entries({ ...filtro, ...(tabela ? { ver: "tabela" } : {}), ...extra }).filter(([, v]) => v));
    return `/operacao${p.size ? `?${p}` : ""}`;
  };

  const numeros: [string, string, string][] = [
    ["Em negociação", String(r.emAberto), "bg-acao"],
    ["Valor em proposta", `${reais(r.valorEmProposta)}/mês`, "bg-[#ff9f43]"],
    ["Fechados", String(r.porEtapa.fechado.total), "bg-secundaria"],
    ["Conversão", r.conversao === null ? "—" : `${r.conversao}%`, "bg-[#9d8cf0]"],
    ["Atrasados", String(r.atrasados), r.atrasados ? "bg-falha" : "bg-apagado"],
    ["Sem próximo passo", String(r.semProximoPasso), r.semProximoPasso ? "bg-atencao" : "bg-apagado"],
  ];
  const campo = "rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm";

  return (
    <>
      <AtalhosOperacao fechar={aberto ? link({ lead: "" }) : null} />
      {aberto && <GavetaLead lead={aberto} linhas={linhas} fechar={link({ lead: "" })} {...extrasGaveta} />}
      <Cabecalho
        titulo="Operação"
        descricao="Prospecção e vendas da SYN. Atalhos: N novo lead · / buscar · R registrar contato · Esc fechar."
        acoes={
          <Link href="/operacao/novo" className="botao botao-primario">
            <Plus aria-hidden className="size-4" strokeWidth={3} /> Novo lead
          </Link>
        }
      />

      <AbasOperacao atual="/operacao" />

      <PedidosDoSite pedidos={pedidosSite} agora={agora} linkFicha={(id) => link({ lead: id })} />

      {/* números finos */}
      <div className="mb-3 flex flex-wrap gap-2">
        {numeros.map(([rotulo, valor, cor]) => (
          <div key={rotulo} className="flex shrink-0 items-center gap-2 rounded-full border-2 border-contorno bg-superficie py-1 pr-3 pl-1 text-sm shadow-[2px_2px_0_var(--sombra)]">
            <span className={`rounded-full border-2 border-contorno px-2 font-titulo font-extrabold text-[#211d3a] ${cor}`}>{valor}</span>
            <span className="font-bold whitespace-nowrap">{rotulo}</span>
          </div>
        ))}
      </div>

      {/* filtros numa linha */}
      <form method="get" className="mb-3 flex flex-wrap items-center gap-2">
        {tabela && <input type="hidden" name="ver" value="tabela" />}
        <label className="relative min-w-0 flex-1 basis-56">
          <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-suave" />
          <input name="busca" defaultValue={filtro.busca} placeholder="Buscar empresa, pessoa, telefone, cidade…" className={`${campo} w-full pl-9`} aria-label="Buscar" />
        </label>
        <select name="responsavel" defaultValue={filtro.responsavel} className={campo} aria-label="Responsável">
          <option value="">Todos os responsáveis</option>
          <option value="ninguem">Sem responsável</option>
          {equipe.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nome}
            </option>
          ))}
        </select>
        <select name="canal" defaultValue={filtro.canal} className={campo} aria-label="Canal de origem">
          <option value="">Todas as origens</option>
          {CANAIS_CRM.map((c) => (
            <option key={c} value={c}>
              {NOMES_CANAL[c]}
            </option>
          ))}
        </select>
        <select name="temperatura" defaultValue={filtro.temperatura} className={campo} aria-label="Temperatura">
          <option value="">Toda temperatura</option>
          {TEMPERATURAS_CRM.map((t) => (
            <option key={t} value={t}>
              {NOMES_TEMPERATURA[t]}
            </option>
          ))}
        </select>
        <button type="submit" className="botao botao-secundario px-3 py-1.5 text-sm">
          Filtrar
        </button>
        {temFiltro && (
          <Link href={tabela ? "/operacao?ver=tabela" : "/operacao"} className="text-sm font-bold text-tinta-suave hover:text-tinta">
            Limpar
          </Link>
        )}
        <span className="ml-auto flex rounded-full border-2 border-contorno p-0.5" role="group" aria-label="Ver como">
          <Link href={link({ ver: "" })} className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold ${!tabela ? "bg-acao text-acao-texto" : "text-tinta-suave"}`}>
            <Columns3 aria-hidden className="size-4" /> Quadro
          </Link>
          <Link href={link({ ver: "tabela" })} className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold ${tabela ? "bg-acao text-acao-texto" : "text-tinta-suave"}`}>
            <Table2 aria-hidden className="size-4" /> Tabela
          </Link>
        </span>
      </form>

      {parado && (
        <p className="mb-3 text-sm">
          Mostrando só as <b>propostas paradas há mais de 7 dias</b> ({contatos.length}).{" "}
          <Link href={link({})} className="font-bold underline">
            Ver todos
          </Link>
        </p>
      )}

      {tabela ? (
        <div className="cartao overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm tabular-nums">
            <thead className="border-b-2 border-contorno text-tinta-suave">
              <tr>
                {["Empresa", "Contato", "Etapa", "Temp.", "Origem", "Responsável", "Valor/mês", "Próximo passo", "Sem contato"].map((h) => (
                  <th key={h} className="px-3 py-2 font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {contatos.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-tinta-suave">
                    Nenhum lead {temFiltro ? "com esses filtros" : "ainda"}.
                  </td>
                </tr>
              )}
              {contatos.map((c) => {
                const atrasado = estaAtrasado(c, agora, config.atrasoDias);
                return (
                  <tr key={c.id} className={`item-lista relative ${esperandoDesde.has(c.id) ? "bg-falha/15" : ""}`}>
                    <td className="px-3 py-2">
                      {/* o link cobre a linha inteira: clicar em qualquer parte abre a ficha */}
                      <Link href={link({ lead: c.id })} scroll={false} className="font-bold after:absolute after:inset-0 hover:underline">
                        {esperandoDesde.has(c.id) && "🔥 "}
                        {c.empresa}
                      </Link>
                      {esperandoDesde.has(c.id) && <span className="block text-xs font-bold text-falha">Pediu contato pelo site, chame agora</span>}
                      {c.cidade && <span className="block text-xs text-tinta-suave">{c.cidade}</span>}
                    </td>
                    <td className="px-3 py-2">{c.responsavel ?? "—"}</td>
                    <td className="px-3 py-2">{NOMES_ETAPA[c.etapa as Etapa]}</td>
                    <td className="px-3 py-2">{NOMES_TEMPERATURA[c.temperatura]}</td>
                    <td className="px-3 py-2">{c.canalOrigem ? NOMES_CANAL[c.canalOrigem] : "—"}</td>
                    <td className="px-3 py-2">{c.responsavelId ? (nomeEquipe.get(c.responsavelId) ?? "—") : "—"}</td>
                    <td className="px-3 py-2">{c.valorMensalCentavos ? reais(c.valorMensalCentavos) : "—"}</td>
                    <td className={`px-3 py-2 ${c.proximoFollowupEm && c.proximoFollowupEm < agora ? "font-bold text-falha" : ""}`}>
                      {dataHora(c.proximoFollowupEm)}
                    </td>
                    <td className={`px-3 py-2 ${atrasado ? "font-bold text-falha" : ""}`}>{diasSemContato(c, agora)} dias</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <>
        {!parado && (
          <Link href="/operacao/prospeccao" className="mb-3 inline-flex flex-wrap items-center gap-x-2 rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm shadow-[2px_2px_0_var(--sombra)] hover:bg-superficie-2">
            <span className="size-3 rounded-full border-2 border-contorno bg-[#9d8cf0]" aria-hidden />
            <b className="tabular-nums">{frios.length}</b> leads frios · <span className="tabular-nums">+{friosSemana}</span> esta semana <span className="font-bold underline">→ ver todos</span>
          </Link>
        )}
        <QuadroOperacao
          etapas={ETAPAS_CRM.filter((e) => e !== "lead_frio")}
          baseLead={link({ lead: "" })}
          nomes={NOMES_ETAPA}
          hoje={hoje}
          contatos={contatos.map((c) => ({
            id: c.id,
            empresa: c.empresa,
            responsavel: c.responsavel,
            cidade: c.cidade,
            etapa: c.etapa as Etapa,
            valorMensalCentavos: c.valorMensalCentavos,
            proximoContato: c.proximoContato,
            clinicaId: c.clinicaId,
            situacaoClinica: c.clinicaId && situacoes[c.clinicaId] ? nomeStatus(situacoes[c.clinicaId]).toLowerCase() : null,
            temperatura: c.temperatura,
            atrasado: estaAtrasado(c, agora, config.atrasoDias),
            pedidoSite: esperandoDesde.get(c.id)?.toISOString() ?? null,
          }))}
        />
        </>
      )}
    </>
  );
}
