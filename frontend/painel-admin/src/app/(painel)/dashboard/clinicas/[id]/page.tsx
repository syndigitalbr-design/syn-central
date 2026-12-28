import Link from "next/link";
import { notFound } from "next/navigation";
import { Formulario } from "@/components/formulario";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { financeiroPorClinica, mesesDaClinica } from "@/lib/financeiro-clinica";
import { reais } from "@/lib/formato";
import { acaoMarcarPago, acaoVencimento } from "../acoes";
import { dataBr, SeloSituacao } from "../situacao";

/** Mês a mês de uma clínica: marcar mensalidade como paga e mudar o dia do vencimento. */
export default async function FinanceiroDaClinica({ params }: PageProps<"/dashboard/clinicas/[id]">) {
  // confere o login aqui também: o layout nem sempre roda de novo (Next.js)
  await exigirAdmin();
  const { id } = await params;
  const banco = await db();
  const c = (await financeiroPorClinica(banco)).find((x) => x.id === id);
  if (!c) notFound();
  const meses = await mesesDaClinica(banco, id, c.vencimentoDia);
  const { iaUsdPorCliente } = await import("@/lib/ia-dolar");
  const { usd } = await import("@/lib/gasto-ia");
  const iaUsd = (await iaUsdPorCliente(banco)).get(id)?.total ?? 0;

  const numeros = [
    ["Por mês", c.mensalidade ? reais(c.mensalidade) : "—"],
    ["Paga desde", dataBr(c.desde)],
    ["Próximo vencimento", c.mensalidade ? dataBr(c.proximoVencimento) : "—"],
    ["Total pago", reais(c.totalPago)],
    ["Custo de IA", usd(iaUsd)],
    ["Sobrou", reais(c.sobrou)],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/dashboard/clinicas" className="pilula -ml-3 text-sm">
          ← Por cliente
        </Link>
        <h2 className="font-titulo text-xl font-extrabold">{c.nome}</h2>
        <SeloSituacao situacao={c.situacao} emAtraso={c.emAtraso} />
        <Link href={`/clinicas/${id}`} className="text-sm font-bold text-tinta-suave hover:text-tinta">
          Abrir o cliente →
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {numeros.map(([nome, valor]) => (
          <div key={nome} className="cartao px-3 py-2.5">
            <p className="font-titulo text-xl font-extrabold tabular-nums">{valor}</p>
            <p className="text-sm text-tinta-suave">{nome}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <div className="space-y-4">
        <Painel titulo="Implantação" faixa="verde" descricao="Paga uma vez só, no começo.">
          {c.implantacao ? (
            <div className="space-y-2">
              <p className="font-titulo text-2xl font-extrabold tabular-nums">{reais(c.implantacao.valor)}</p>
              <p className="text-sm">{c.implantacao.pagoEm ? <b>✅ paga em {dataBr(c.implantacao.pagoEm)}</b> : <span className="text-tinta-suave">a receber</span>}</p>
              <Formulario
                acao={acaoMarcarPago.bind(null, c.implantacao.id, !c.implantacao.pagoEm)}
                textoBotao={c.implantacao.pagoEm ? "Desfazer" : "Marcar como paga hoje"}
                textoEnviando="Salvando…"
                variante={c.implantacao.pagoEm ? "secundario" : undefined}
              />
            </div>
          ) : (
            <p className="text-sm text-tinta-suave">Sem valor de implantação.</p>
          )}
          <p className="mt-2 text-xs text-tinta-suave">
            O valor e a data se mudam no{" "}
            <Link href={`/clinicas/${id}`} className="font-bold underline">
              cadastro do cliente
            </Link>
            .
          </p>
        </Painel>
        <Painel titulo="Dia do vencimento" faixa="amarelo">
          <Formulario acao={acaoVencimento.bind(null, id)} textoBotao="Salvar" className="space-y-2">
            <label className="grid gap-1 text-sm font-bold">
              Vence todo dia
              <input
                type="number"
                name="dia"
                min={1}
                max={28}
                required
                defaultValue={c.vencimentoDia}
                className="w-24 rounded-xl border-2 border-contorno bg-superficie px-3 py-1.5"
              />
            </label>
          </Formulario>
          <p className="mt-2 text-xs text-tinta-suave">De 1 a 28 (todo mês tem). O valor é a mensalidade cadastrada no cliente (Visão geral).</p>
        </Painel>
        </div>

        <Painel titulo="Mês a mês" faixa="verde">
          {meses.length === 0 ? (
            <p className="text-sm text-tinta-suave">Nenhuma mensalidade ainda. Ela aparece sozinha quando o cliente está ativo e tem mensalidade.</p>
          ) : (
            <ul className="divide-y-2 divide-dashed divide-linha">
              {meses.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                  <span className="w-20 font-bold tabular-nums">{m.mes.split("-").reverse().join("/")}</span>
                  <span className="tabular-nums">{reais(m.valor)}</span>
                  <span className="text-sm text-tinta-suave tabular-nums">vence {dataBr(m.vence)}</span>
                  <span className="text-sm">
                    {m.pagoEm ? (
                      <span className="font-bold">✅ pago em {dataBr(m.pagoEm)}</span>
                    ) : m.atrasada ? (
                      <span className="font-bold text-falha">atrasada</span>
                    ) : (
                      <span className="text-tinta-suave">a receber</span>
                    )}
                  </span>
                  <span className="ml-auto">
                    <Formulario
                      acao={acaoMarcarPago.bind(null, m.id, !m.pagoEm)}
                      textoBotao={m.pagoEm ? "Desfazer" : "Marcar como pago"}
                      textoEnviando="Salvando…"
                      variante={m.pagoEm ? "secundario" : undefined}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Painel>
      </div>
    </div>
  );
}
