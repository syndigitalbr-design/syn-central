import Link from "next/link";
import { connection } from "next/server";
import { Painel } from "@/components/ui";
import { Formulario } from "@/components/formulario";
import {
  Barras,
  Cartao,
  Dinheiro,
  dinheiro,
  diaComSemana,
  nomeCategoria,
} from "@/components/whatsapp/numeros";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { cotacaoDolar } from "@/lib/cotacao-dolar";
import {
  resumoMetaSyn,
  sincronizarGastosMeta,
} from "@/lib/whatsapp/meta-gastos";
import { acaoAtualizarGastosMeta } from "./acoes";

const QUALIDADE: Record<string, string> = {
  GREEN: "🟢 Alta",
  YELLOW: "🟡 Média",
  RED: "🔴 Baixa",
};
const int = (n: number) => n.toLocaleString("pt-BR");

/**
 * Dashboard → WhatsApp oficial (03/12/2026, etapa 6): o que a conta da SYN na Meta gastou, quem mais
 * gastou, quantas pessoas cada cliente ainda pode chamar hoje. Os gastos vêm da Meta (copiados de hora
 * em hora para o banco).
 */
export default async function DashboardWhatsapp() {
  await exigirAdmin();
  await connection();
  const banco = await db();
  await sincronizarGastosMeta(banco).catch(() => null); // no máximo 1 vez por hora
  const [r, dolar] = await Promise.all([
    resumoMetaSyn(banco),
    cotacaoDolar(banco),
  ]);
  const d = (v: number) => (
    <Dinheiro valor={v} moeda={r.moeda} dolar={dolar.valor} />
  );
  const semDados = !r.atualizadoEm;

  return (
    <div className="space-y-6">
      {semDados && (
        <p className="rounded-xl border-2 border-contorno bg-superficie-2 p-3 text-sm">
          {r.erro ? (
            <>
              Não deu para ler os gastos na Meta: <b>{r.erro}</b>
            </>
          ) : (
            <>
              Ainda não há gastos copiados da Meta. Confira se o token da Meta
              está em{" "}
              <Link
                href="/configuracoes?aba=apis"
                className="font-bold underline"
              >
                Configurações → APIs
              </Link>{" "}
              e aperte &quot;Atualizar agora&quot;.
            </>
          )}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao
          titulo="Gasto no mês (toda a SYN)"
          valor={d(r.gastoMes)}
          detalhe={<>previsão do mês: {d(r.previsaoMes)}</>}
        />
        <Cartao
          titulo="Hoje"
          valor={d(r.gastoHoje)}
          detalhe={<>ontem: {d(r.gastoOntem)}</>}
        />
        <Cartao
          titulo="Média por dia (mês)"
          valor={d(r.mediaDiaMes)}
          detalhe={
            r.mediaMensal === null ? (
              "ainda não há mês fechado"
            ) : (
              <>média por mês: {d(r.mediaMensal)}</>
            )
          }
        />
        <Cartao
          titulo="Dia de maior gasto (mês)"
          valor={r.diaMaiorGasto ? diaComSemana(r.diaMaiorGasto.dia) : "—"}
          detalhe={
            r.diaMaiorGasto ? d(r.diaMaiorGasto.custo) : "sem gasto no mês"
          }
        />
        <Cartao
          titulo="Mensagens pagas (mês)"
          valor={int(r.pagasMes)}
          detalhe={`${int(r.gratisMes)} grátis (respostas em até 24 h)`}
        />
        <Cartao
          titulo="Clientes na API oficial"
          valor={int(r.clientes.length)}
          detalhe="os outros falam pela Evolution"
        />
        <Cartao
          titulo="Pessoas que ainda dá para chamar hoje"
          valor={(() => {
            const nums = r.clientes
              .map((c) => c.restantes)
              .filter((x): x is number => typeof x === "number");
            if (r.clientes.some((c) => c.restantes === null))
              return "sem limite";
            return nums.length ? int(nums.reduce((s, x) => s + x, 0)) : "—";
          })()}
          detalhe="somando os números de todos os clientes (limite da Meta em 24 h)"
        />
        <Cartao
          titulo="Números sem cliente"
          valor={d(r.semCliente)}
          detalhe="gasto no mês de números de teste ou soltos"
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="rounded-xl border-2 border-contorno bg-superficie p-3">
          <p className="mb-2 text-xs font-bold text-tinta-suave">
            Gasto por dia (30 dias)
          </p>
          <Barras
            rotulo="Gasto por dia"
            pontos={r.porDia.map((p) => ({
              dia: p.dia,
              valor: p.custo,
              texto: `${dinheiro(p.custo, r.moeda, dolar.valor).principal} · ${p.volume} msgs`,
            }))}
          />
        </div>
        <div className="rounded-xl border-2 border-contorno bg-superficie p-3 text-sm">
          <p className="mb-2 text-xs font-bold text-tinta-suave">
            No mês, por tipo de mensagem
          </p>
          {r.porCategoria.length === 0 ? (
            <p className="text-tinta-suave">Nada ainda.</p>
          ) : (
            <ul className="space-y-1">
              {r.porCategoria.map((c) => (
                <li key={c.categoria} className="flex justify-between gap-2">
                  <span>
                    {nomeCategoria(c.categoria)}{" "}
                    <span className="text-tinta-suave">· {int(c.volume)}</span>
                  </span>
                  <b>{dinheiro(c.custo, r.moeda, dolar.valor).principal}</b>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-tinta-suave">
            Atendimento (responder em até 24 h) é grátis. Paga-se o modelo:
            Utilidade (lembrete) é barato; Marketing (retomar conversa) é o mais
            caro.
          </p>
        </div>
      </div>

      <Painel
        titulo="Quem mais gastou no mês"
        descricao="Clientes na API oficial, do maior gasto para o menor."
      >
        {r.clientes.length === 0 ? (
          <p className="text-sm text-tinta-suave">
            Nenhum cliente na API oficial ainda. Escolha &quot;API oficial
            (Meta)&quot; na aba WhatsApp do cliente.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs text-tinta-suave">
                <tr>
                  <th className="py-1.5 pr-2">#</th>
                  <th className="py-1.5 pr-2">Cliente</th>
                  <th className="py-1.5 pr-2 text-right">Gasto no mês</th>
                  <th className="py-1.5 pr-2 text-right">Marketing</th>
                  <th className="py-1.5 pr-2 text-right">Utilidade</th>
                  <th className="py-1.5 pr-2 text-right">Msgs pagas</th>
                  <th className="py-1.5 pr-2 text-right">
                    Ainda dá p/ chamar hoje
                  </th>
                  <th className="py-1.5">Qualidade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {r.clientes.map((c, i) => (
                  <tr key={c.clinicaId}>
                    <td className="py-2 pr-2 font-bold text-tinta-suave">
                      {i + 1}
                    </td>
                    <td className="py-2 pr-2">
                      <Link
                        href={`/clinicas/${c.clinicaId}/whatsapp`}
                        className="font-bold hover:underline"
                      >
                        {c.nome}
                      </Link>
                      <span className="block text-xs text-tinta-suave">
                        {c.numero ?? "sem número"}
                      </span>
                    </td>
                    <td className="py-2 pr-2 text-right font-bold">
                      {dinheiro(c.gastoMes, r.moeda, dolar.valor).principal}
                    </td>
                    <td className="py-2 pr-2 text-right">
                      {dinheiro(c.marketing, r.moeda, dolar.valor).principal}
                    </td>
                    <td className="py-2 pr-2 text-right">
                      {dinheiro(c.utilidade, r.moeda, dolar.valor).principal}
                    </td>
                    <td className="py-2 pr-2 text-right">{int(c.pagasMes)}</td>
                    <td className="py-2 pr-2 text-right">
                      {c.restantes === null
                        ? "sem limite"
                        : c.restantes === undefined
                          ? "—"
                          : `${int(c.restantes)} de ${int(c.limite as number)}`}
                    </td>
                    <td className="py-2">
                      {c.qualidade
                        ? (QUALIDADE[c.qualidade] ?? c.qualidade)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>

      <div className="flex flex-wrap items-center gap-3 text-xs text-tinta-suave">
        <span>
          {r.atualizadoEm
            ? `Gastos copiados da Meta em ${new Date(r.atualizadoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })} (de hora em hora).`
            : "Os gastos são copiados da Meta de hora em hora."}{" "}
          Valores aproximados da Meta, na moeda da conta ({r.moeda})
          {r.moeda === "USD"
            ? `; em reais pelo dólar de ${dolar.valor.toFixed(2).replace(".", ",")}`
            : ""}
          .
        </span>
        {r.erro && !semDados && (
          <span className="font-bold text-falha">
            Última tentativa deu erro: {r.erro}
          </span>
        )}
        <Formulario
          acao={acaoAtualizarGastosMeta}
          textoBotao="Atualizar agora"
          textoEnviando="Atualizando…"
          variante="discreto"
        />
      </div>
    </div>
  );
}
