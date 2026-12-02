import Link from "next/link";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { gerarMensalidades, mesDe } from "@/lib/financeiro";
import { financeiroPorClinica, iaPorCliente } from "@/lib/financeiro-clinica";
import { reais } from "@/lib/formato";
import { nomeStatus } from "@/lib/rotulos";
import { previsaoFinanceira } from "@/lib/previsao";
import { dataBr, SeloSituacao } from "./situacao";

/** Financeiro por clínica (item H da lista A–L): uma linha por clínica; clicar abre o mês a mês. */
export default async function FinanceiroPorClinica() {
  // confere o login aqui também: o layout nem sempre roda de novo (Next.js)
  await exigirAdmin();
  const banco = await db();
  await gerarMensalidades(banco, mesDe(new Date()));
  const [lista, ia, previsao] = await Promise.all([financeiroPorClinica(banco), iaPorCliente(banco), previsaoFinanceira(banco)]);
  // custos fixos do mês (servidor, Claude Pro, ferramentas…: despesas "repete todo mês") divididos entre quem paga
  const pagantes = lista.filter((c) => c.mensalidade > 0).length;
  const rateio = pagantes ? Math.round(previsao.fixasMes / pagantes) : 0;
  const fixos = previsao.itensFixos.filter((i) => i.tipo === "despesa");
  const zero = { hoje: 0, mes: 0, ano: 0, total: 0 };
  const cor = (v: number) => (v < 0 ? "text-falha" : "text-ok");
  const total = lista.reduce((t, c) => ({ pago: t.pago + c.totalPago, ia: t.ia + c.custoIa }), { pago: 0, ia: 0 });

  if (lista.length === 0) return <p className="cartao px-4 py-6 text-center text-tinta-suave">Nenhum cliente cadastrado.</p>;

  return (
    <div className="space-y-3">
      <p className="text-sm text-tinta-suave">
        A mensalidade de cada mês entra sozinha como “a receber”. Marque como paga no mês a mês do cliente (clique no nome).
        Sobrou = total pago menos o custo de IA. Lucro no mês = mensalidade menos a IA do mês. Verde é lucro, vermelho é prejuízo.
      </p>
      <div className="rounded-painel border-2 border-linha bg-superficie-2 p-3 text-sm">
        <p className="font-bold">
          Custos fixos do mês: {reais(previsao.fixasMes)} ÷ {pagantes} {pagantes === 1 ? "cliente que paga" : "clientes que pagam"} = {reais(rateio)} por cliente
        </p>
        <p className="text-tinta-suave">
          {fixos.length
            ? fixos.map((i) => `${i.descricao} ${reais(i.centavos)}`).join(" · ")
            : "Nenhuma despesa marcada como “repete todo mês” ainda. Lance o servidor, o Claude Pro e as ferramentas em Lançamentos, com “repete todo mês”."}
        </p>
        <p className="text-tinta-suave">“Lucro real no mês” = mensalidade − IA do mês − a parte de cada cliente nos custos fixos.</p>
      </div>
      <div className="cartao overflow-x-auto">
        <table className="w-full min-w-[1300px] text-left text-[15px]">
          <thead className="border-b-2 border-contorno text-sm text-tinta-suave">
            <tr>
              <th className="px-4 py-3 font-bold">Cliente</th>
              <th className="px-4 py-3 font-bold">Por mês</th>
              <th className="px-4 py-3 font-bold">Paga desde</th>
              <th className="px-4 py-3 font-bold">Próx. vencimento</th>
              <th className="px-4 py-3 font-bold">Situação</th>
              <th className="px-4 py-3 text-right font-bold">Total pago</th>
              <th className="px-4 py-3 text-right font-bold">IA hoje</th>
              <th className="px-4 py-3 text-right font-bold">IA no mês</th>
              <th className="px-4 py-3 text-right font-bold">IA no ano</th>
              <th className="px-4 py-3 text-right font-bold">Lucro no mês</th>
              <th className="px-4 py-3 text-right font-bold">Fixos (parte)</th>
              <th className="px-4 py-3 text-right font-bold">Lucro real no mês</th>
              <th className="px-4 py-3 text-right font-bold">IA total</th>
              <th className="px-4 py-3 text-right font-bold">Sobrou (total)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linha">
            {lista.map((c) => (
              <tr key={c.id} className="item-lista">
                <td className="px-4 py-2.5">
                  <Link href={`/dashboard/clinicas/${c.id}`} className="font-bold hover:underline">
                    {c.nome}
                  </Link>
                  <span className="block text-xs text-tinta-suave">{nomeStatus(c.status as never)}</span>
                </td>
                <td className="px-4 py-2.5 tabular-nums">{c.mensalidade ? reais(c.mensalidade) : "—"}</td>
                <td className="px-4 py-2.5 tabular-nums">{dataBr(c.desde)}</td>
                <td className="px-4 py-2.5 tabular-nums">{c.mensalidade ? `${dataBr(c.proximoVencimento)} (dia ${c.vencimentoDia})` : "—"}</td>
                <td className="px-4 py-2.5">
                  <SeloSituacao situacao={c.situacao} emAtraso={c.emAtraso} />
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">{reais(c.totalPago)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{reais((ia.get(c.id) ?? zero).hoje)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{reais((ia.get(c.id) ?? zero).mes)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{reais((ia.get(c.id) ?? zero).ano)}</td>
                <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${cor(c.mensalidade - (ia.get(c.id) ?? zero).mes)}`}>
                  {reais(c.mensalidade - (ia.get(c.id) ?? zero).mes)}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">{c.mensalidade ? reais(rateio) : "—"}</td>
                <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${cor(c.mensalidade - (ia.get(c.id) ?? zero).mes - (c.mensalidade ? rateio : 0))}`}>
                  {reais(c.mensalidade - (ia.get(c.id) ?? zero).mes - (c.mensalidade ? rateio : 0))}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">{reais(c.custoIa)}</td>
                <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${cor(c.sobrou)}`}>{reais(c.sobrou)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-contorno font-extrabold">
            <tr>
              <td className="px-4 py-2.5" colSpan={5}>
                Total
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">{reais(total.pago)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums" colSpan={6} />
              <td className="px-4 py-2.5 text-right tabular-nums">{reais(total.ia)}</td>
              <td className={`px-4 py-2.5 text-right tabular-nums ${cor(total.pago - total.ia)}`}>{reais(total.pago - total.ia)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
