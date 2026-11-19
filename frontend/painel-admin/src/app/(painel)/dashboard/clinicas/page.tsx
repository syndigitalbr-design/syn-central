import Link from "next/link";
import { db } from "@/db";
import { gerarMensalidades, mesDe } from "@/lib/financeiro";
import { financeiroPorClinica } from "@/lib/financeiro-clinica";
import { reais } from "@/lib/formato";
import { nomeStatus } from "@/lib/rotulos";
import { dataBr, SeloSituacao } from "./situacao";

/** Financeiro por clínica (item H da lista A–L): uma linha por clínica; clicar abre o mês a mês. */
export default async function FinanceiroPorClinica() {
  const banco = await db();
  await gerarMensalidades(banco, mesDe(new Date()));
  const lista = await financeiroPorClinica(banco);
  const total = lista.reduce((t, c) => ({ pago: t.pago + c.totalPago, ia: t.ia + c.custoIa }), { pago: 0, ia: 0 });

  if (lista.length === 0) return <p className="cartao px-4 py-6 text-center text-tinta-suave">Nenhuma clínica cadastrada.</p>;

  return (
    <div className="space-y-3">
      <p className="text-sm text-tinta-suave">
        A mensalidade de cada mês entra sozinha como “a receber”. Marque como paga no mês a mês da clínica (clique no nome).
        Sobrou = total pago menos o custo de IA.
      </p>
      <div className="cartao overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-[15px]">
          <thead className="border-b-2 border-contorno text-sm text-tinta-suave">
            <tr>
              <th className="px-4 py-3 font-bold">Clínica</th>
              <th className="px-4 py-3 font-bold">Por mês</th>
              <th className="px-4 py-3 font-bold">Paga desde</th>
              <th className="px-4 py-3 font-bold">Próx. vencimento</th>
              <th className="px-4 py-3 font-bold">Situação</th>
              <th className="px-4 py-3 text-right font-bold">Total pago</th>
              <th className="px-4 py-3 text-right font-bold">Custo de IA</th>
              <th className="px-4 py-3 text-right font-bold">Sobrou</th>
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
                <td className="px-4 py-2.5 text-right tabular-nums">{reais(c.custoIa)}</td>
                <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${c.sobrou < 0 ? "text-falha" : ""}`}>{reais(c.sobrou)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-contorno font-extrabold">
            <tr>
              <td className="px-4 py-2.5" colSpan={5}>
                Total
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">{reais(total.pago)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{reais(total.ia)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{reais(total.pago - total.ia)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
