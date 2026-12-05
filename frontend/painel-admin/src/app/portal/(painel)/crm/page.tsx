import Link from "next/link";
import { Download, Plus, Search, X } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { db } from "@/db";
import { dataParaDia } from "@/lib/agenda-datas";
import { atividadesDoContato, funilCliente, tarefasAbertas, type FiltroCrm } from "@/lib/cliente/crm";
import { exigirCliente } from "@/lib/cliente/sessao";
import { configuracaoCliente } from "@/lib/cliente/painel";
import { travadoSemWhatsapp } from "@/lib/cliente/recursos";
import { temAcesso } from "@/lib/cliente/planos";
import { reais, telefone, textoVendas } from "@/lib/formato";
import { RecursoBloqueado, WhatsappPrimeiro } from "../trava";
import { FotoContato } from "../ui";
import { acaoConcluirTarefa, acaoCriarContato, acaoMoverCrm, acaoSalvarEtapas } from "./acoes";
import { FichaCrm } from "./ficha";
import { ConcluirTarefa, EditorEtapas, QuadroCrm, type ColunaCrm } from "./quadro";

const VISOES: [string, string][] = [
  ["quadro", "Quadro"],
  ["lista", "Lista"],
  ["tarefas", "Tarefas"],
  ["etapas", "Etapas"],
];
const dataCurta = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const t = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const campo = "rounded-lg border border-linha-forte bg-superficie px-3 py-2 text-[13px] text-tinta";

/**
 * CRM do cliente (completo em 29/11/2026): quadro com arrastar, lista, tarefas com vencimento e etapas
 * editáveis. Clicar num contato abre a ficha (dados, tarefas, histórico). Os números do topo são
 * sempre da empresa inteira; os filtros mudam só o quadro, a lista e a planilha.
 */
export default async function CrmCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const banco = await db();
  const cfg = await configuracaoCliente(banco, c.clinicaId);
  if (!temAcesso(cfg?.plano, "crm")) return <RecursoBloqueado recurso="crm" planoAtual={cfg?.plano} clinicaNome={c.clinicaNome} />;
  if (travadoSemWhatsapp(cfg, c.admin)) return <WhatsappPrimeiro oQue="o seu CRM" clinicaNome={c.clinicaNome} />;

  const visao = VISOES.some(([v]) => v === sp.ver) ? t(sp.ver) : "quadro";
  const filtro: FiltroCrm = { busca: t(sp.busca), etiqueta: t(sp.etiqueta), responsavel: t(sp.responsavel), situacao: sp.situacao === "atrasadas" || sp.situacao === "paradas" ? sp.situacao : "" };
  const filtrando = Object.values(filtro).some(Boolean);
  const hoje = dataParaDia(new Date());
  const f = await funilCliente(banco, c.clinicaId, filtro);
  const consulta = (extra: Record<string, string>) => {
    const q = new URLSearchParams(Object.entries({ ver: visao === "quadro" ? "" : visao, ...filtro, ...extra } as Record<string, string>).filter(([, v]) => v));
    return q.size ? `?${q}` : "";
  };
  // a ficha aberta vem do funil inteiro (não some se o filtro mudar)
  const idAberto = t(sp.c);
  const aberto = idAberto ? (f.cartoes.find((x) => x.id === idAberto) ?? (await funilCliente(banco, c.clinicaId)).cartoes.find((x) => x.id === idAberto)) : undefined;
  const [atividades, tarefas] = await Promise.all([aberto ? atividadesDoContato(banco, c.clinicaId, aberto.id) : null, visao === "tarefas" ? tarefasAbertas(banco, c.clinicaId) : []]);

  const colunas: ColunaCrm[] = f.colunas.map((col) => ({
    etapa: col.etapa,
    nome: col.nome,
    tipo: col.tipo,
    valor: col.valorCentavos ? reais(col.valorCentavos) : null,
    cartoes: col.cartoes.map((x) => ({
      id: x.id,
      href: `/crm${consulta({ c: x.id })}`,
      nome: x.nome || telefone(x.telefone),
      foto: x.foto,
      interesse: x.interesse,
      valor: x.valorCentavos ? reais(x.valorCentavos) : null,
      proximo: x.proxima ? `Próximo passo ${dataCurta(x.proxima)}` : null,
      atrasado: x.atrasada,
      parado: x.parado ? `Parado há ${x.diasNaEtapa} dias` : null,
      etiquetas: x.etiquetas,
      responsavel: x.responsavel,
    })),
  }));
  const nomeEtapa = new Map(f.etapas.map((e) => [e.chave, e.nome]));
  const vendas = textoVendas(f.ganhos, f.ganhoCentavos, f.ganhosSemValor);
  const numeros: [string, string, string?][] = [
    ["Em negociação", reais(f.emAberto)],
    ["Vendido", vendas.valor, vendas.aviso ?? undefined],
    ["Ticket médio", f.ticketCentavos === null ? "—" : reais(f.ticketCentavos)],
    ["Conversão", f.conversao === null ? "—" : `${f.conversao}%`],
  ];

  return (
    <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta">CRM</h1>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Ver como" className="flex gap-1 rounded-lg border border-linha bg-superficie p-1">
            {VISOES.map(([v, nome]) => (
              <Link
                key={v}
                href={`/crm${consulta({ ver: v === "quadro" ? "" : v })}`}
                aria-current={visao === v ? "page" : undefined}
                className={`rounded-md px-3 py-1.5 text-[13px] ${visao === v ? "bg-marca font-medium text-white" : "text-tinta-media hover:bg-realce"}`}
              >
                {nome}
              </Link>
            ))}
          </nav>
          <Link href={`/crm${consulta({ novo: "1" })}`} scroll={false} className="inline-flex items-center gap-1.5 rounded-lg bg-marca px-3.5 py-2 text-[13px] font-medium text-white">
            <Plus className="size-4" /> Novo contato
          </Link>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-y-3 rounded-xl border border-linha bg-superficie px-5 py-3 lg:grid-cols-6 lg:divide-x lg:divide-linha">
        {numeros.map(([nome, valor, aviso]) => (
          <div key={nome} className="lg:px-4 lg:first:pl-0" title={aviso}>
            <dt className="text-[12px] text-tinta-suave">{nome}</dt>
            <dd className={`text-[17px] font-semibold tabular-nums ${/vendid/i.test(nome) ? "text-verde-suave" : /negocia/i.test(nome) ? "text-azul" : /convers/i.test(nome) ? "text-roxo-suave" : "text-tinta"}`}>{valor}</dd>
            {aviso && <dd className="max-w-56 text-[11.5px] leading-snug text-laranja-suave">{aviso}</dd>}
          </div>
        ))}
        <Link href={`/crm${consulta({ ver: visao === "lista" ? "lista" : "", situacao: filtro.situacao === "atrasadas" ? "" : "atrasadas" })}`} className="group lg:px-4">
          <span className="block text-[12px] text-tinta-suave group-hover:underline">Passos atrasados</span>
          <span className={`text-[17px] font-semibold tabular-nums ${f.atrasadas ? "text-vermelho-suave" : "text-tinta"}`}>{f.atrasadas}</span>
        </Link>
        <Link href={`/crm${consulta({ ver: visao === "lista" ? "lista" : "", situacao: filtro.situacao === "paradas" ? "" : "paradas" })}`} className="group lg:px-4">
          <span className="block text-[12px] text-tinta-suave group-hover:underline">Parados há 7 dias ou mais</span>
          <span className="text-[17px] font-semibold text-tinta tabular-nums">{f.paradas}</span>
        </Link>
      </dl>

      {(visao === "quadro" || visao === "lista") && (
        <form method="get" className="flex flex-wrap items-center gap-2">
          {visao !== "quadro" && <input type="hidden" name="ver" value={visao} />}
          <label className={`${campo} flex min-w-0 flex-1 basis-56 items-center gap-2`}>
            <Search className="size-4 shrink-0 text-tinta-suave" />
            <input name="busca" defaultValue={filtro.busca} placeholder="Buscar nome, número, interesse ou etiqueta" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-tinta-suave" />
          </label>
          {f.etiquetas.length > 0 && (
            <select name="etiqueta" defaultValue={filtro.etiqueta} aria-label="Etiqueta" className={campo}>
              <option value="">Todas as etiquetas</option>
              {f.etiquetas.map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
          )}
          {f.responsaveis.length > 0 && (
            <select name="responsavel" defaultValue={filtro.responsavel} aria-label="Responsável" className={campo}>
              <option value="">Todos os responsáveis</option>
              {f.responsaveis.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          )}
          <select name="situacao" defaultValue={filtro.situacao} aria-label="Situação" className={campo}>
            <option value="">Qualquer situação</option>
            <option value="atrasadas">Passo atrasado</option>
            <option value="paradas">Parados</option>
          </select>
          <button type="submit" className={`${campo} font-medium hover:bg-realce`}>
            Filtrar
          </button>
          {filtrando && (
            <Link href={visao === "quadro" ? "/crm" : `/crm?ver=${visao}`} className="text-[13px] font-medium text-azul hover:underline">
              Limpar
            </Link>
          )}
          <a href={`/crm/planilha${consulta({ ver: "" })}`} className="ml-auto inline-flex items-center gap-1.5 text-[13px] font-medium text-azul hover:underline">
            <Download className="size-4" /> Planilha
          </a>
        </form>
      )}

      {f.total === 0 && (visao === "quadro" || visao === "lista") ? (
        <p className="cartao p-8 text-center text-sm text-tinta-suave">Quem falar com o seu WhatsApp aparece aqui sozinho. Você também pode criar um contato agora.</p>
      ) : visao === "quadro" ? (
        <QuadroCrm colunas={colunas} mover={acaoMoverCrm} />
      ) : visao === "lista" ? (
        <div className="cartao overflow-auto lg:min-h-0 lg:flex-1">
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead className="sticky top-0 bg-superficie text-tinta-suave">
              <tr className="border-b border-linha">
                {["Contato", "Etapa", "Interesse", "Valor", "Responsável", "Próximo passo", "Na etapa"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {f.cartoes.map((x) => (
                <tr key={x.id} className="hover:bg-realce">
                  <td className="px-4 py-2.5">
                    <Link href={`/crm${consulta({ c: x.id })}`} scroll={false} className="flex items-center gap-2.5 font-medium text-tinta hover:underline">
                      <FotoContato foto={x.foto} className="size-8" />
                      {x.nome || telefone(x.telefone)}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-tinta-media">{nomeEtapa.get(x.etapa)}</td>
                  <td className="px-4 py-2.5 text-tinta-media">{x.interesse}</td>
                  <td className="px-4 py-2.5 text-tinta tabular-nums">{x.valorCentavos ? reais(x.valorCentavos) : ""}</td>
                  <td className="px-4 py-2.5 text-tinta-media">{x.responsavel}</td>
                  <td className={`px-4 py-2.5 tabular-nums ${x.atrasada ? "font-semibold text-vermelho-suave" : "text-tinta-media"}`}>{x.proxima ? dataCurta(x.proxima) : ""}</td>
                  <td className={`px-4 py-2.5 tabular-nums ${x.parado ? "text-laranja-suave" : "text-tinta-media"}`}>{x.diasNaEtapa} {x.diasNaEtapa === 1 ? "dia" : "dias"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : visao === "tarefas" ? (
        <section className="cartao p-5">
          {tarefas.length === 0 ? (
            <p className="text-sm text-tinta-suave">Nenhuma tarefa aberta. Abra um contato no quadro para criar a primeira.</p>
          ) : (
            <ul className="divide-y divide-linha">
              {tarefas.map((x) => (
                <li key={x.id} className="flex items-start gap-3 py-3 text-sm">
                  <ConcluirTarefa id={x.id} concluir={acaoConcluirTarefa} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-tinta">{x.texto}</span>
                    <Link href={`/crm${consulta({ c: x.contatoId })}`} scroll={false} className="text-[13px] text-azul hover:underline">
                      {x.nome || telefone(x.telefone)}
                    </Link>
                  </span>
                  <span className={`shrink-0 text-[13px] tabular-nums ${x.venceEm && x.venceEm <= hoje ? "font-semibold text-vermelho-suave" : "text-tinta-suave"}`}>{x.venceEm ? (x.venceEm === hoje ? "Hoje" : dataCurta(x.venceEm)) : "Sem data"}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section className="cartao max-w-2xl p-5">
          <h2 className="text-[15px] font-semibold text-tinta">Etapas do funil</h2>
          <p className="mt-1 mb-4 text-sm text-tinta-media">Monte o caminho que o seu cliente percorre. Se apagar uma etapa, quem estava nela volta para a primeira.</p>
          <Formulario key={f.etapas.map((e) => e.chave + e.nome).join()} acao={acaoSalvarEtapas} textoBotao="Salvar funil" className="space-y-4">
            <EditorEtapas etapas={f.etapas} />
          </Formulario>
        </section>
      )}

      {aberto && atividades && (
        <FichaCrm x={aberto} etapas={f.etapas} atividades={atividades} voltar={`/crm${consulta({})}`} hoje={hoje} listas={{ responsaveis: f.responsaveis, motivos: f.motivosPerda.map(([m]) => m) }} />
      )}
      {!aberto && sp.novo === "1" && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <Link href={`/crm${consulta({})}`} scroll={false} aria-label="Fechar" className="flex-1 bg-black/40" />
          <aside className="h-full w-full max-w-md overflow-y-auto border-l border-linha bg-superficie p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-tinta">Novo contato</h2>
              <Link href={`/crm${consulta({})}`} scroll={false} aria-label="Fechar" className="rounded-lg p-2 text-tinta-media hover:bg-realce">
                <X className="size-5" />
              </Link>
            </div>
            <Formulario acao={acaoCriarContato} textoBotao="Criar contato" className="space-y-3">
              {(
                [
                  ["Nome", "nome", "text", true, ""],
                  ["Telefone com DDD", "telefone", "tel", true, "(11) 98888-7777"],
                  ["Interesse", "interesse", "text", false, "Ex.: implante"],
                  ["Origem", "origem", "text", false, "Ex.: indicação"],
                  ["Valor (R$)", "valor", "text", false, "1.500,00"],
                ] as const
              ).map(([nome, name, tipo, obrigatorio, exemplo]) => (
                <label key={name} className="block text-[13px] font-medium text-tinta-media">
                  {nome}
                  <input name={name} type={tipo} required={obrigatorio} maxLength={80} placeholder={exemplo} className="mt-1 block w-full rounded-lg border border-linha-forte bg-superficie px-3 py-2 text-sm font-normal text-tinta" />
                </label>
              ))}
            </Formulario>
          </aside>
        </div>
      )}
    </div>
  );
}
