import Link from "next/link";
import { Search } from "lucide-react";
import { CampoDinheiro } from "@/components/campo-dinheiro";
import { Formulario } from "@/components/formulario";
import { Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { nomesDasOpcoes } from "@/lib/opcoes";
import { listarClinicas } from "@/lib/clinicas";
import { diaDe, listarLancamentos, mesDe, somarMeses } from "@/lib/financeiro";
import { reais } from "@/lib/formato";
import { mesDaUrl, SeletorMes } from "../mes";
import { acaoApagarLancamento, acaoNovoLancamento } from "./acoes";

const estiloSelect =
  "w-full cursor-pointer rounded-campo border-2 border-contorno bg-superficie px-3 py-2 text-[15px] hover:bg-superficie-2 focus:shadow-[3px_3px_0_var(--acao)] focus:outline-none";

const FILTROS = [
  ["todos", "Todos"],
  ["receita", "Entradas"],
  ["despesa", "Saídas"],
  ["automatico", "Automáticos"],
] as const;

function variacao(atual: number, antes: number) {
  if (!antes) return null;
  const pct = Math.round(((atual - antes) / Math.abs(antes)) * 100);
  return pct === 0 ? "igual ao mês anterior" : `${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}% contra o mês anterior`;
}

export default async function Lancamentos({ searchParams }: PageProps<"/dashboard/lancamentos">) {
  const sp = await searchParams;
  const mes = mesDaUrl(sp.mes);
  const filtro = FILTROS.some(([k]) => k === sp.ver) ? String(sp.ver) : "todos";
  const busca = typeof sp.busca === "string" ? sp.busca.trim().toLowerCase() : "";
  const banco = await db();
  const nomes = await nomesDasOpcoes(banco);
  const nomeCategoria = nomes.categoria;
  const [lista, anterior, clinicas] = await Promise.all([
    listarLancamentos(banco, mes),
    listarLancamentos(banco, somarMeses(mes, -1)),
    listarClinicas(banco),
  ]);
  const agora = new Date();
  const hoje = diaDe(agora);
  const dataPadrao = mes === mesDe(agora) ? hoje : `${mes}-01`;

  const soma = (ls: typeof lista, tipo: string) => ls.filter((l) => l.tipo === tipo).reduce((s, l) => s + l.valorCentavos, 0);
  const entradas = soma(lista, "receita");
  const saidas = soma(lista, "despesa");
  const saldo = entradas - saidas;
  const saldoAntes = soma(anterior, "receita") - soma(anterior, "despesa");
  const despesas = lista.filter((l) => l.tipo === "despesa");
  const maior = despesas.reduce<(typeof lista)[number] | null>((m, l) => (!m || l.valorCentavos > m.valorCentavos ? l : m), null);
  const diasDoMes = mes === mesDe(agora) ? Number(hoje.slice(8, 10)) : new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0)).getUTCDate();
  const porCategoria = Object.entries(
    lista.reduce<Record<string, number>>((acc, l) => {
      const chave = `${l.tipo}:${l.categoria}`;
      acc[chave] = (acc[chave] ?? 0) + l.valorCentavos;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);

  const visiveis = lista.filter(
    (l) =>
      (filtro === "todos" || (filtro === "automatico" ? l.automatico : l.tipo === filtro)) &&
      (!busca || l.descricao.toLowerCase().includes(busca) || nomeCategoria(l.categoria).toLowerCase().includes(busca)),
  );

  const cartoes: [string, string, string | null, string][] = [
    ["Entradas", reais(entradas), variacao(entradas, soma(anterior, "receita")), "bg-secundaria"],
    ["Saídas", reais(saidas), variacao(saidas, soma(anterior, "despesa")), "bg-acao"],
    ["Saldo do mês", reais(saldo), variacao(saldo, saldoAntes), saldo >= 0 ? "bg-secundaria" : "bg-falha"],
    ["Maior despesa", maior ? reais(maior.valorCentavos) : "—", maior?.descricao ?? null, "bg-[#ff9f43]"],
    ["Gasto médio por dia", reais(Math.round(saidas / Math.max(1, diasDoMes))), `${lista.length} lançamentos no mês`, "bg-[#9d8cf0]"],
  ];
  const linkFiltro = (v: string) => `?mes=${mes}&ver=${v}${busca ? `&busca=${encodeURIComponent(busca)}` : ""}`;

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100dvh-150px)] lg:min-h-[520px]">
      <div className="flex flex-wrap items-center gap-3">
        <SeletorMes mes={mes} caminho="/dashboard/lancamentos" />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {cartoes.map(([nome, valor, nota, cor]) => (
          <div key={nome} className="cartao flex gap-2.5 p-2.5">
            <span className={`w-1.5 shrink-0 rounded-full ${cor}`} aria-hidden />
            <div className="min-w-0">
              <p className="text-xs font-bold text-tinta-suave">{nome}</p>
              <p className="font-titulo text-lg leading-tight font-extrabold tabular-nums">{valor}</p>
              {nota && <p className="truncate text-xs text-tinta-suave">{nota}</p>}
            </div>
          </div>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[340px_1fr]">
        <Painel titulo="Novo lançamento" faixa="amarelo" className="self-start">
          <Formulario acao={acaoNovoLancamento} textoBotao="Salvar lançamento" className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="mb-1 block text-sm font-bold">Tipo</span>
                <select name="categoria" required className={estiloSelect} defaultValue="servidor">
                  <optgroup label="Saídas (despesas)">
                    {nomes.da("despesa").map((o) => (
                      <option key={o.valor} value={o.valor}>{o.nome}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Entradas (receitas)">
                    {nomes.da("receita").map((o) => (
                      <option key={o.valor} value={o.valor}>{o.nome}</option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-bold">Cliente</span>
                <select name="clinicaId" className={estiloSelect} defaultValue="">
                  <option value="">Da SYN</option>
                  {clinicas.map((c) => (
                    <option key={c.id} value={c.id}>{c.nome}</option>
                  ))}
                </select>
              </label>
            </div>
            <Campo rotulo="Descrição" name="descricao" required placeholder="Ex.: Hostinger KVM 1" />
            <div className="grid grid-cols-2 gap-2.5">
              <CampoDinheiro rotulo="Valor (R$)" name="valor" required placeholder="49,90" />
              <Campo rotulo="Data" name="data" type="date" required defaultValue={dataPadrao} />
            </div>
            <label className="flex items-center gap-2 text-sm font-bold">
              <input type="checkbox" name="recorrente" className="size-4 accent-[var(--acao)]" />
              Repete todo mês (custo fixo, ex.: servidor) — entra na previsão mensal
            </label>
          </Formulario>
        </Painel>

        <div className="flex min-h-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {FILTROS.map(([k, nome]) => (
              <Link key={k} href={linkFiltro(k)} aria-current={filtro === k ? "true" : undefined} className="pilula py-1 text-sm">
                {nome}
              </Link>
            ))}
            <form method="get" className="w-full sm:ml-auto sm:w-auto">
              <input type="hidden" name="mes" value={mes} />
              <input type="hidden" name="ver" value={filtro} />
              <label className="relative block">
                <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-suave" />
                <input
                  name="busca"
                  defaultValue={busca}
                  placeholder="Buscar descrição ou tipo…"
                  aria-label="Buscar lançamentos"
                  className="w-full rounded-full border-2 border-contorno bg-superficie py-1.5 pr-3 pl-9 text-sm sm:w-60"
                />
              </label>
            </form>
          </div>

          {porCategoria.length > 0 && (
            <ul className="flex flex-wrap gap-1.5 text-xs" aria-label="Total por tipo">
              {porCategoria.map(([chave, v]) => {
                const [tipo, cat] = chave.split(":");
                return (
                  <li key={chave} className="inline-flex items-center gap-1.5 rounded-full border-2 border-contorno bg-superficie px-2 py-0.5">
                    <span className={`size-2.5 rounded-full ${tipo === "receita" ? "bg-serie-1" : "bg-serie-2"}`} aria-hidden />
                    <span className="font-bold">{nomeCategoria(cat)}</span>
                    <span className="tabular-nums">{reais(v)}</span>
                    <span className="text-tinta-suave">({Math.round((v / ((tipo === "receita" ? entradas : saidas) || 1)) * 100)}%)</span>
                  </li>
                );
              })}
            </ul>
          )}

          {visiveis.length === 0 ? (
            <div className="rounded-painel border-2 border-dashed border-linha-forte bg-superficie/60 px-6 py-10 text-center text-tinta-suave">
              Nenhum lançamento {filtro !== "todos" || busca ? "com esse filtro" : "neste mês"}.
            </div>
          ) : (
            <ul className="cartao min-h-0 flex-1 divide-y-2 divide-dashed divide-linha overflow-y-auto">
              {visiveis.map((l) => (
                <li key={l.id} className="item-lista flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 sm:flex-nowrap">
                  <span
                    aria-hidden
                    className={`grid size-8 shrink-0 place-items-center rounded-full border-2 border-contorno font-titulo text-lg font-extrabold text-[#211d3a] ${
                      l.tipo === "receita" ? "bg-secundaria" : "bg-acao"
                    }`}
                  >
                    {l.tipo === "receita" ? "+" : "−"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{l.descricao}</p>
                    <p className="text-xs text-tinta-suave">
                      {nomeCategoria(l.categoria)}, {l.data.split("-").reverse().join("/")}
                      {l.automatico && ", automático"}
                    </p>
                  </div>
                  <p className={`ml-11 shrink-0 font-titulo text-base font-extrabold tabular-nums sm:ml-0 sm:text-lg ${l.tipo === "despesa" ? "text-falha" : "text-ok"}`}>
                    {l.tipo === "despesa" ? "−" : "+"}
                    {reais(l.valorCentavos)}
                  </p>
                  <Formulario
                    acao={acaoApagarLancamento.bind(null, l.id)}
                    textoBotao="Apagar"
                    textoEnviando="…"
                    variante="perigo"
                    className="ml-auto shrink-0 [&_button]:px-2.5 [&_button]:py-1 [&_button]:text-xs"
                    confirmar={`Apagar "${l.descricao}" (${reais(l.valorCentavos)})?`}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
