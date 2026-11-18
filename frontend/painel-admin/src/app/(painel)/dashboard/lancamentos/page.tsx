import Link from "next/link";
import { Search } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Campo, Painel } from "@/components/ui";
import { db } from "@/db";
import { CATEGORIAS_DESPESA, CATEGORIAS_RECEITA } from "@/db/schema";
import { listarClinicas } from "@/lib/clinicas";
import { diaDe, listarLancamentos, mesDe, NOMES_CATEGORIA, somarMeses } from "@/lib/financeiro";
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
  const maiorCategoria = Math.max(1, ...porCategoria.map(([, v]) => v));

  const visiveis = lista.filter(
    (l) =>
      (filtro === "todos" || (filtro === "automatico" ? l.automatico : l.tipo === filtro)) &&
      (!busca || l.descricao.toLowerCase().includes(busca) || (NOMES_CATEGORIA[l.categoria] ?? "").toLowerCase().includes(busca)),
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SeletorMes mes={mes} caminho="/dashboard/lancamentos" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {cartoes.map(([nome, valor, nota, cor]) => (
          <div key={nome} className="cartao flex gap-3 p-3">
            <span className={`w-1.5 shrink-0 rounded-full ${cor}`} aria-hidden />
            <div className="min-w-0">
              <p className="text-xs font-bold text-tinta-suave">{nome}</p>
              <p className="font-titulo text-xl leading-tight font-extrabold tabular-nums">{valor}</p>
              {nota && <p className="truncate text-xs text-tinta-suave">{nota}</p>}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <div className="space-y-4">
          <Painel titulo="Novo lançamento" faixa="amarelo">
            <Formulario acao={acaoNovoLancamento} textoBotao="Salvar lançamento" className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-sm font-bold">Tipo</span>
                <select name="categoria" required className={estiloSelect} defaultValue="servidor">
                  <optgroup label="Saídas (despesas)">
                    {CATEGORIAS_DESPESA.map((c) => (
                      <option key={c} value={c}>{NOMES_CATEGORIA[c]}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Entradas (receitas)">
                    {CATEGORIAS_RECEITA.map((c) => (
                      <option key={c} value={c}>{NOMES_CATEGORIA[c]}</option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <Campo rotulo="Descrição" name="descricao" required placeholder="Ex.: Hostinger KVM 1" />
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo="Valor (R$)" name="valor" inputMode="decimal" required placeholder="49,90" />
                <Campo rotulo="Data" name="data" type="date" required defaultValue={dataPadrao} />
              </div>
              <label className="block">
                <span className="mb-1 block text-sm font-bold">Clínica (opcional)</span>
                <select name="clinicaId" className={estiloSelect} defaultValue="">
                  <option value="">Nenhuma, é da SYN</option>
                  {clinicas.map((c) => (
                    <option key={c.id} value={c.id}>{c.nome}</option>
                  ))}
                </select>
              </label>
            </Formulario>
          </Painel>

          <Painel titulo="Por tipo" faixa="verde">
            {porCategoria.length === 0 ? (
              <p className="text-sm text-tinta-suave">Nada lançado neste mês.</p>
            ) : (
              <ul className="space-y-2">
                {porCategoria.map(([chave, v]) => {
                  const [tipo, cat] = chave.split(":");
                  return (
                    <li key={chave}>
                      <div className="flex justify-between gap-2 text-sm">
                        <span className="font-bold">{NOMES_CATEGORIA[cat]}</span>
                        <span className="tabular-nums">{reais(v)}</span>
                      </div>
                      <div className="mt-0.5 h-2.5 rounded-full bg-superficie-2">
                        <div
                          className={`h-full rounded-full ${tipo === "receita" ? "bg-serie-1" : "bg-serie-2"}`}
                          style={{ width: `${Math.max(3, (v / maiorCategoria) * 100)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-2 flex gap-3 text-xs text-tinta-suave">
              <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-serie-1" aria-hidden />Entrada</span>
              <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-serie-2" aria-hidden />Saída</span>
            </p>
          </Painel>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {FILTROS.map(([k, nome]) => (
              <Link key={k} href={linkFiltro(k)} aria-current={filtro === k ? "true" : undefined} className="pilula py-1 text-sm">
                {nome}
              </Link>
            ))}
            <form method="get" className="ml-auto">
              <input type="hidden" name="mes" value={mes} />
              <input type="hidden" name="ver" value={filtro} />
              <label className="relative block">
                <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-suave" />
                <input
                  name="busca"
                  defaultValue={busca}
                  placeholder="Buscar descrição ou tipo…"
                  aria-label="Buscar lançamentos"
                  className="w-60 rounded-full border-2 border-contorno bg-superficie py-1.5 pr-3 pl-9 text-sm"
                />
              </label>
            </form>
          </div>

          {visiveis.length === 0 ? (
            <div className="rounded-painel border-2 border-dashed border-linha-forte bg-superficie/60 px-6 py-10 text-center text-tinta-suave">
              Nenhum lançamento {filtro !== "todos" || busca ? "com esse filtro" : "neste mês"}.
            </div>
          ) : (
            <ul className="cartao divide-y-2 divide-dashed divide-linha overflow-hidden">
              {visiveis.map((l) => (
                <li key={l.id} className="item-lista flex items-center gap-3 px-4 py-2.5">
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
                      {NOMES_CATEGORIA[l.categoria]}, {l.data.split("-").reverse().join("/")}
                      {l.automatico && ", automático"}
                    </p>
                  </div>
                  <p className={`shrink-0 font-titulo text-lg font-extrabold tabular-nums ${l.tipo === "despesa" ? "text-falha" : "text-ok"}`}>
                    {l.tipo === "despesa" ? "−" : "+"}
                    {reais(l.valorCentavos)}
                  </p>
                  <Formulario
                    acao={acaoApagarLancamento.bind(null, l.id)}
                    textoBotao="Apagar"
                    textoEnviando="…"
                    variante="perigo"
                    className="shrink-0 [&_button]:px-2.5 [&_button]:py-1 [&_button]:text-xs"
                    confirmar={`Apagar "${l.descricao}" (${reais(l.valorCentavos)})?`}
                  />
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-tinta-suave">Mensalidades automáticas podem ser apagadas se a clínica não pagou naquele mês.</p>
        </div>
      </div>
    </div>
  );
}
