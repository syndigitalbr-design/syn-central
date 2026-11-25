import Link from "next/link";
import { ArrowLeft, Gauge } from "lucide-react";
import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { Aviso, Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { calcularCapacidade } from "@/lib/capacidade";
import { reais } from "@/lib/formato";
import { usoDoServidor } from "@/lib/integracoes/easypanel";

const gb = (mb: number) => `${(mb / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} GB`;
const pct = (v: number) => `${Math.round(v)}%`;

/**
 * Servidor → Capacidade (24/11/2026): quanto cada cliente pesa no servidor (ao vivo, estimado),
 * quantos clientes ainda cabem, quando será preciso o upgrade na Hostinger e quanto o servidor
 * custa por cliente. Conta em src/lib/capacidade.ts.
 */
export default async function Capacidade() {
  await exigirAdmin();
  const banco = await db();
  const uso = await usoDoServidor(banco).catch(() => null);
  const c = await calcularCapacidade(banco, uso);
  const meses = c.mesesAteLimite;
  const quando =
    meses === null
      ? "Sem clientes novos nos últimos 90 dias: sem previsão de quando enche."
      : meses < 1
        ? "No ritmo atual, o limite chega em menos de 1 mês."
        : `No ritmo atual (${c.ritmoMes.toLocaleString("pt-BR")} cliente${c.ritmoMes === 1 ? "" : "s"} novo${c.ritmoMes === 1 ? "" : "s"} por mês), o limite chega em ≈ ${Math.round(meses)} ${Math.round(meses) === 1 ? "mês" : "meses"}.`;
  const proximo = c.porPlano.find((p) => !p.atual && p.cabem > (c.porPlano.find((x) => x.atual)?.cabem ?? 0));

  return (
    <>
      <AtualizarSozinho segundos={10} />
      <div className="mb-3">
        <Link href="/servidor" className="inline-flex items-center gap-1 text-sm font-bold text-tinta-suave hover:text-tinta">
          <ArrowLeft aria-hidden className="size-4" /> Servidor
        </Link>
      </div>
      <Cabecalho titulo="Capacidade do servidor" descricao="Quanto cada cliente pesa, quantos ainda cabem e quando trocar de plano. Atualiza a cada 10 s." />
      <div className="space-y-4">
        {!c.medido && (
          <Aviso tipo="info">
            Sem os números do Easypanel (configure em Configurações → APIs). As contas de quantos cabem só aparecem com eles.
          </Aviso>
        )}
        {c.alertas.map((a) => (
          <Aviso key={a} tipo="erro">
            {a}
          </Aviso>
        ))}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(
            [
              ["Plano agora", c.plano ? `${c.plano.nome} · ${c.plano.nucleos} núcleo${c.plano.nucleos > 1 ? "s" : ""}` : c.medido ? gb(c.memTotalMb) : "—", c.medido ? `memória ${gb(c.memUsadaMb)} de ${gb(c.memTotalMb)}` : ""],
              ["Cabem mais", c.medido ? `${c.cabemMais} clientes` : "—", `cada um ≈ ${c.mbPorCliente} MB de memória`],
              ["Clientes conectados", String(c.clientesConectados), `processador ${pct(c.cpuPct)} · disco ${pct(c.discoPct)}`],
              ["Servidor por cliente", c.custoPorCliente !== null ? reais(c.custoPorCliente) : "—", c.custoServidorMes ? `servidor ${reais(c.custoServidorMes)}/mês` : "marque o servidor como “repete todo mês” em Lançamentos"],
            ] as const
          ).map(([rotulo, valor, nota]) => (
            <div key={rotulo} className="cartao p-3">
              <p className="text-xs font-bold text-tinta-suave">{rotulo}</p>
              <p className="font-titulo text-xl font-extrabold tabular-nums">{valor}</p>
              {nota && <p className="text-xs text-tinta-suave">{nota}</p>}
            </div>
          ))}
        </div>

        <Painel faixa="amarelo" titulo="Quando fazer o upgrade" descricao="Conta pela memória, que é o que acaba primeiro com WhatsApps conectados. Deixa 15% de folga.">
          <p className="font-semibold">{c.medido ? quando : "Configure o Easypanel para ver a previsão."}</p>
          {proximo && c.medido && (
            <p className="mt-1 text-sm text-tinta-suave">
              Próximo plano: <strong>{proximo.nome}</strong> ({proximo.nucleos} núcleos, {proximo.memGb} GB) aguenta ≈ {proximo.cabem} clientes no total. Confira o
              preço atual no site da Hostinger.
            </p>
          )}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm tabular-nums">
              <thead className="border-b-2 border-contorno text-tinta-suave">
                <tr>
                  <th className="px-2 py-1.5 font-bold">Plano Hostinger</th>
                  <th className="px-2 py-1.5 font-bold">Núcleos</th>
                  <th className="px-2 py-1.5 font-bold">Memória</th>
                  <th className="px-2 py-1.5 font-bold">Disco</th>
                  <th className="px-2 py-1.5 text-right font-bold">Clientes no total (≈)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {c.porPlano.map((p) => (
                  <tr key={p.nome} className={p.atual ? "bg-acao/15 font-bold" : ""}>
                    <td className="px-2 py-1.5">
                      {p.nome} {p.atual && <span className="rounded-full bg-acao px-1.5 text-[11px] text-acao-texto">o de agora</span>}
                    </td>
                    <td className="px-2 py-1.5">{p.nucleos}</td>
                    <td className="px-2 py-1.5">{p.memGb} GB</td>
                    <td className="px-2 py-1.5">{p.discoGb} GB</td>
                    <td className="px-2 py-1.5 text-right">{c.medido ? p.cabem : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Painel>

        <Painel
          faixa="verde"
          titulo="Quanto cada cliente usa agora"
          descricao="Estimativa ao vivo (o servidor não mede cliente por cliente): memória = a sessão do WhatsApp conectado; processador = a parte de cada um nas mensagens e respostas da IA da última hora."
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm tabular-nums">
              <thead className="border-b-2 border-contorno text-tinta-suave">
                <tr>
                  <th className="px-2 py-1.5 font-bold">Cliente</th>
                  <th className="px-2 py-1.5 text-right font-bold">Mensagens (1 h)</th>
                  <th className="px-2 py-1.5 text-right font-bold">Respostas IA (1 h)</th>
                  <th className="px-2 py-1.5 font-bold">Parte do trabalho</th>
                  <th className="px-2 py-1.5 text-right font-bold">Memória</th>
                  <th className="px-2 py-1.5 text-right font-bold">Processador</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {c.clientes.map((x) => (
                  <tr key={x.id} className="item-lista">
                    <td className="px-2 py-1.5">
                      <Link href={`/clinicas/${x.id}`} className="font-bold hover:underline">
                        {x.nome}
                      </Link>
                      {!x.conectado && <span className="ml-1 text-xs text-tinta-suave">(WhatsApp desconectado)</span>}
                    </td>
                    <td className="px-2 py-1.5 text-right">{x.mensagensHora}</td>
                    <td className="px-2 py-1.5 text-right">{x.respostasHora}</td>
                    <td className="px-2 py-1.5">
                      <span className="flex items-center gap-2">
                        <span className="h-2.5 w-24 overflow-hidden rounded-full bg-superficie-2">
                          <span className="block h-full rounded-full bg-grafico-barra" style={{ width: `${Math.round(x.parcela * 100)}%` }} />
                        </span>
                        {Math.round(x.parcela * 100)}%
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-right">{x.memMb ? `${x.memMb} MB` : "—"}</td>
                    <td className="px-2 py-1.5 text-right">{c.medido ? `${x.cpuPct.toLocaleString("pt-BR")}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Painel>
        <p className="flex items-center gap-1.5 text-xs text-tinta-suave">
          <Gauge aria-hidden className="size-4" /> Números da máquina vindos do Easypanel. O peso de cada cliente é estimado.
        </p>
      </div>
    </>
  );
}
