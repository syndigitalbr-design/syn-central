import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { nomeStatus } from "@/lib/rotulos";
import { resultadosDosClientes, type LinhaResultado } from "@/lib/resultados-clientes";
import { ATALHOS_RESULTADOS, filtrarResultados, intervaloDe, lerFiltroResultados, SITUACOES, type Coluna } from "@/lib/resultados-filtro";

const usd = (micro: number) => `US$ ${(micro / 1_000_000).toFixed(2).replace(".", ",")}`;
const n = (v: number) => v.toLocaleString("pt-BR");
const dataBr = (s: string) => s.split("-").reverse().join("/");

const COLS: [Coluna, string][] = [
  ["nome", "Cliente"],
  ["recebidas", "Recebidas"],
  ["respostasIa", "Respostas IA"],
  ["contatos", "Contatos"],
  ["semHumano", "Sem ninguém"],
  ["pediuPessoa", "Pediram pessoa"],
  ["agendados", "Horários"],
  ["followups", "Follow-ups"],
  ["horas", "Horas econ."],
  ["custoUsdMicro", "Custo IA"],
];

/**
 * Dashboard → Resultados (02/12/2026; filtros refeitos em 10/12/2026, pedido do Matheus): o
 * atendimento de cada cliente no período. Período por atalho (Hoje, Ontem, 7 dias… Tudo) ou de/até;
 * filtros de cliente, situação, nome e "só com movimento"; compara com o período anterior; clique no
 * título da coluna para ordenar.
 */
export default async function Resultados({ searchParams }: PageProps<"/dashboard/resultados">) {
  await exigirAdmin();
  const sp = await searchParams;
  const f = lerFiltroResultados(sp);
  const banco = await db();
  const [todas, antes] = await Promise.all([
    resultadosDosClientes(banco, ...intervaloDe(f.periodo)),
    f.anterior ? resultadosDosClientes(banco, ...intervaloDe(f.anterior)) : Promise.resolve(null),
  ]);
  const linhas = filtrarResultados(todas, f);
  const ids = new Set(linhas.map((l) => l.id));
  const linhasAntes = antes ? antes.filter((l) => ids.has(l.id)) : null;
  const soma = (ls: LinhaResultado[], k: keyof LinhaResultado) => ls.reduce((t, l) => t + Number(l[k]), 0);

  // monta o endereço mantendo os outros filtros
  const atual: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v) atual[k] = v;
  const url = (troca: Record<string, string | null>) => {
    const q = new URLSearchParams(atual);
    for (const [k, v] of Object.entries(troca)) {
      if (v === null) q.delete(k);
      else q.set(k, v);
    }
    q.delete("mes");
    const s = q.toString();
    return `/dashboard/resultados${s ? `?${s}` : ""}`;
  };

  const totais: [string, keyof LinhaResultado, (v: number) => string, string][] = [
    ["Mensagens recebidas", "recebidas", n, "de contatos"],
    ["Respostas da IA", "respostasIa", n, "mensagens que a IA mandou"],
    ["Horas economizadas", "horas", (v) => `${n(Math.round(v * 10) / 10)} h`, "estimativa: 3 min por resposta"],
    ["Contatos atendidos pela IA", "contatos", n, `${n(soma(linhas, "semHumano"))} sem precisar de ninguém`],
    ["Pediram uma pessoa", "pediuPessoa", n, "vendedor ou equipe"],
    ["Horários combinados", "agendados", n, "marcados pela IA"],
    ["Follow-ups enviados", "followups", n, "retomadas da IA"],
    ["Custo da IA", "custoUsdMicro", usd, "no período"],
  ];
  const textoPeriodo = !f.periodo ? "Desde o começo" : f.periodo.de === f.periodo.ate ? dataBr(f.periodo.de) : `${dataBr(f.periodo.de)} a ${dataBr(f.periodo.ate)}`;
  const filtrando = !!(f.cliente || f.situacao || f.busca || f.soMovimento);

  return (
    <div className="space-y-4">
      {/* FILTROS */}
      <section className="cartao space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm font-bold">Período:</span>
          {ATALHOS_RESULTADOS.map(([k, t]) => (
            <Link key={k} href={url({ p: k, de: null, ate: null })} scroll={false} aria-current={f.atalho === k ? "page" : undefined} className="pilula px-3 text-sm">
              {t}
            </Link>
          ))}
        </div>
        <form method="get" action="/dashboard/resultados" className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-bold">
            De
            <input type="date" name="de" defaultValue={f.periodo?.de ?? ""} className="mt-1 block rounded-campo border-2 border-contorno bg-superficie px-2 py-1.5 font-normal" />
          </label>
          <label className="text-sm font-bold">
            Até
            <input type="date" name="ate" defaultValue={f.periodo?.ate ?? ""} className="mt-1 block rounded-campo border-2 border-contorno bg-superficie px-2 py-1.5 font-normal" />
          </label>
          <label className="text-sm font-bold">
            Cliente
            <select name="cliente" defaultValue={f.cliente} className="mt-1 block max-w-56 rounded-campo border-2 border-contorno bg-superficie px-2 py-1.5 font-normal">
              <option value="">Todos os clientes</option>
              {[...todas]
                .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
            </select>
          </label>
          <label className="text-sm font-bold">
            Situação
            <select name="situacao" defaultValue={f.situacao} className="mt-1 block rounded-campo border-2 border-contorno bg-superficie px-2 py-1.5 font-normal">
              {SITUACOES.map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold">
            Buscar nome
            <input name="busca" defaultValue={f.busca} placeholder="Ex.: Bella" className="mt-1 block w-40 rounded-campo border-2 border-contorno bg-superficie px-2 py-1.5 font-normal" />
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm font-bold">
            <input type="checkbox" name="mov" value="1" defaultChecked={f.soMovimento} className="size-4" /> Só com movimento
          </label>
          {f.atalho && <input type="hidden" name="p" value={f.atalho} />}
          <input type="hidden" name="ordem" value={f.ordem} />
          <input type="hidden" name="dir" value={f.dir} />
          <button type="submit" className="botao botao-primario">
            Filtrar
          </button>
          {(filtrando || f.atalho !== "mes") && (
            <Link href="/dashboard/resultados" className="botao botao-discreto">
              Limpar tudo
            </Link>
          )}
        </form>
        <p className="text-sm text-tinta-suave">
          Mostrando <b className="text-tinta">{textoPeriodo}</b> · {linhas.length} de {todas.length} clientes
          {f.anterior ? ` · comparando com ${dataBr(f.anterior.de)} a ${dataBr(f.anterior.ate)}` : ""}
        </p>
      </section>

      {/* TOTAIS (dos clientes filtrados), com a comparação */}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {totais.map(([t, k, fmt, d]) => {
          const v = soma(linhas, k);
          const a = linhasAntes ? soma(linhasAntes, k) : null;
          const pct = a ? Math.round(((v - a) / a) * 100) : null;
          // custo subir é ruim; o resto subir é bom
          const bom = pct === null ? null : k === "custoUsdMicro" ? pct <= 0 : pct >= 0;
          return (
            <li key={t} className="cartao p-3">
              <p className="text-xs font-bold text-tinta-suave">{t}</p>
              <p className="flex items-baseline gap-2 font-titulo text-2xl font-extrabold tabular-nums">
                {fmt(v)}
                {pct !== null && pct !== 0 && (
                  <span className={`flex items-center text-xs font-bold ${bom ? "text-[#2f7d57]" : "text-[#b4403a]"}`} title={`Antes: ${fmt(a!)}`}>
                    {pct > 0 ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />}
                    {Math.abs(pct)}%
                  </span>
                )}
              </p>
              <p className="text-xs text-tinta-suave">{d}</p>
            </li>
          );
        })}
      </ul>

      <Painel
        faixa="roxo"
        titulo="Cliente por cliente"
        descricao="Tudo contado das conversas de verdade. “Sem ninguém” = conversas em que a IA resolveu e ninguém da equipe precisou entrar. Clique no título da coluna para ordenar e no nome para abrir o cliente."
      >
        {linhas.length === 0 ? (
          <p className="p-4 text-sm text-tinta-suave">Nenhum cliente com esses filtros.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm tabular-nums">
              <thead className="border-b-2 border-contorno text-tinta-suave">
                <tr>
                  {COLS.map(([k, h], i) => {
                    const ativa = f.ordem === k;
                    const proxima = ativa ? (f.dir === "desc" ? "asc" : "desc") : k === "nome" ? "asc" : "desc";
                    return (
                      <th key={k} className={`px-2 py-2 font-bold ${i ? "text-right" : ""}`} aria-sort={ativa ? (f.dir === "asc" ? "ascending" : "descending") : undefined}>
                        <Link href={url({ ordem: k, dir: proxima })} scroll={false} className={`inline-flex items-center gap-1 hover:text-tinta ${ativa ? "text-tinta underline" : ""}`}>
                          {h}
                          {ativa && (f.dir === "asc" ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />)}
                        </Link>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {linhas.map((l) => (
                  <tr key={l.id} className="item-lista relative">
                    <td className="px-2 py-2">
                      <Link href={`/clinicas/${l.id}`} className="font-bold after:absolute after:inset-0 hover:underline">
                        {l.nome}
                      </Link>
                      <span className="block text-xs text-tinta-suave">{nomeStatus(l.status as never)}</span>
                    </td>
                    <td className="px-2 py-2 text-right">{n(l.recebidas)}</td>
                    <td className="px-2 py-2 text-right">{n(l.respostasIa)}</td>
                    <td className="px-2 py-2 text-right">{n(l.contatos)}</td>
                    <td className="px-2 py-2 text-right">{n(l.semHumano)}</td>
                    <td className="px-2 py-2 text-right">{n(l.pediuPessoa)}</td>
                    <td className="px-2 py-2 text-right">{n(l.agendados)}</td>
                    <td className="px-2 py-2 text-right">{n(l.followups)}</td>
                    <td className="px-2 py-2 text-right">{n(l.horas)} h</td>
                    <td className="px-2 py-2 text-right">{usd(l.custoUsdMicro)}</td>
                  </tr>
                ))}
              </tbody>
              {linhas.length > 1 && (
                <tfoot className="border-t-2 border-contorno font-bold">
                  <tr>
                    <td className="px-2 py-2">Total ({linhas.length})</td>
                    {(["recebidas", "respostasIa", "contatos", "semHumano", "pediuPessoa", "agendados", "followups"] as const).map((k) => (
                      <td key={k} className="px-2 py-2 text-right">
                        {n(soma(linhas, k))}
                      </td>
                    ))}
                    <td className="px-2 py-2 text-right">{n(Math.round(soma(linhas, "horas") * 10) / 10)} h</td>
                    <td className="px-2 py-2 text-right">{usd(soma(linhas, "custoUsdMicro"))}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Painel>
    </div>
  );
}
